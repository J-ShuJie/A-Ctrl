import { describe, expect, it } from "vitest";
import {
  applyImportedProjectSource,
  isFalShareUrl,
  isXiaoyunqueShareUrl,
  parseImportedProjectSources,
  splitImportedProjectSources,
  type ImportedProjectDraft,
} from "./projectImport";

const SHARE_A = "024f7186-d550-4453-9ba2-6676ba4863a7";
const SHARE_B = "4c0407e6-2ca4-4349-9bf5-bdfc07c740bb";

function falShareUrl(shareId: string) {
  return `https://fal.ai/models/fal-ai/kling-video/v3/pro/image-to-video?share=${shareId}`;
}

function xiaoyunqueShareUrl(shareId: string) {
  return `https://xyq.jianying.com/replay?tab_name=integrated-agent&thread_id=thread-a&entrance_from=history&share_id=${shareId}`;
}

function importedDraft(overrides: Partial<ImportedProjectDraft> = {}): ImportedProjectDraft {
  return {
    title: "",
    icon: "",
    createdAt: "",
    requestId: "",
    prompt: "",
    duration: "",
    model: "",
    platform: "",
    generationElapsed: "",
    sourceAccount: "",
    jsonPayload: "",
    resultAssets: [],
    promptAssets: [],
    customFields: [],
    fieldLabels: {},
    ...overrides,
  };
}

describe("isFalShareUrl", () => {
  it("accepts https fal.ai model share URLs with UUID share ids", () => {
    expect(isFalShareUrl(falShareUrl(SHARE_A))).toBe(true);
    expect(isFalShareUrl(`https://www.fal.ai/models/fal-ai/kling-video/v3/pro/image-to-video?share=${SHARE_A}`)).toBe(true);
  });

  it("rejects non-fal, non-https, missing share, and invalid share URLs", () => {
    expect(isFalShareUrl(`https://example.com/models/fal-ai/kling-video?share=${SHARE_A}`)).toBe(false);
    expect(isFalShareUrl(`http://fal.ai/models/fal-ai/kling-video?share=${SHARE_A}`)).toBe(false);
    expect(isFalShareUrl("https://fal.ai/models/fal-ai/kling-video/v3/pro/image-to-video")).toBe(false);
    expect(isFalShareUrl("https://fal.ai/models/fal-ai/kling-video/v3/pro/image-to-video?share=not-a-uuid")).toBe(false);
  });
});

describe("isXiaoyunqueShareUrl", () => {
  it("accepts xiaoyunque replay share URLs with share ids", () => {
    expect(isXiaoyunqueShareUrl(xiaoyunqueShareUrl("5169219252492"))).toBe(true);
    expect(isXiaoyunqueShareUrl("https://xiaoyunque.jianying.com/replay?share_id=abc_123")).toBe(true);
  });

  it("rejects non-xiaoyunque, non-https, missing share, and non-replay URLs", () => {
    expect(isXiaoyunqueShareUrl("https://example.com/replay?share_id=5169219252492")).toBe(false);
    expect(isXiaoyunqueShareUrl("http://xyq.jianying.com/replay?share_id=5169219252492")).toBe(false);
    expect(isXiaoyunqueShareUrl("https://xyq.jianying.com/asset?share_id=5169219252492")).toBe(false);
    expect(isXiaoyunqueShareUrl("https://xyq.jianying.com/replay")).toBe(false);
  });
});

describe("splitImportedProjectSources", () => {
  it("keeps multiple fal share URLs as separate supported URL items", () => {
    const first = falShareUrl(SHARE_A);
    const second = falShareUrl(SHARE_B);

    const items = splitImportedProjectSources(`${first}\n\n${second}`);

    expect(items).toHaveLength(2);
    expect(items.map((item) => item.kind)).toEqual(["url", "url"]);
    expect(items.map((item) => item.source)).toEqual([first, second]);
  });

  it("keeps xiaoyunque replay share URLs as supported URL items", () => {
    const source = xiaoyunqueShareUrl("5169219252492");

    const items = splitImportedProjectSources(source);

    expect(items).toEqual([{ kind: "url", source, start: 0, end: source.length }]);
  });

  it("splits adjacent fal and xiaoyunque share URLs", () => {
    const first = falShareUrl(SHARE_A);
    const second = xiaoyunqueShareUrl("5169219252492");

    const items = splitImportedProjectSources(`${first}${second}`);

    expect(items).toHaveLength(2);
    expect(items.map((item) => item.kind)).toEqual(["url", "url"]);
    expect(items.map((item) => item.source)).toEqual([first, second]);
  });

  it("splits adjacent fal share URLs even without whitespace", () => {
    const first = falShareUrl(SHARE_A);
    const second = falShareUrl(SHARE_B);

    const items = splitImportedProjectSources(`${first}${second}`);

    expect(items).toHaveLength(2);
    expect(items.map((item) => item.kind)).toEqual(["url", "url"]);
    expect(items.map((item) => item.source)).toEqual([first, second]);
  });

  it("marks ordinary URLs as unsupported instead of loaded fal share URLs", () => {
    const source = "https://example.com/project?id=123";

    const items = splitImportedProjectSources(source);

    expect(items).toEqual([{ kind: "unsupported-url", source, start: 0, end: source.length }]);
  });

  it("splits adjacent ordinary URLs as separate unsupported URL items", () => {
    const first = "https://example.com/first";
    const second = "https://example.com/second";

    const items = splitImportedProjectSources(`${first}${second}`);

    expect(items).toHaveLength(2);
    expect(items.map((item) => item.kind)).toEqual(["unsupported-url", "unsupported-url"]);
    expect(items.map((item) => item.source)).toEqual([first, second]);
  });

  it("does not treat malformed fal share URL text as a supported URL", () => {
    const source = `${falShareUrl(SHARE_A)}abc`;

    const items = splitImportedProjectSources(source);

    expect(items).toHaveLength(1);
    expect(items[0]?.kind).toBe("unsupported-url");
    expect(items[0]?.source).toBe(source);
  });

  it("trims punctuation from fal share URL matches", () => {
    const source = `${falShareUrl(SHARE_A)}.`;

    const items = splitImportedProjectSources(source);

    expect(items).toHaveLength(1);
    expect(items[0]?.kind).toBe("url");
    expect(items[0]?.source).toBe(falShareUrl(SHARE_A));
  });

  it("splits a complete JSON array into individual JSON items", () => {
    const items = splitImportedProjectSources(JSON.stringify([{ prompt: "first" }, { prompt: "second" }]));

    expect(items).toHaveLength(2);
    expect(items.map((item) => item.kind)).toEqual(["json", "json"]);
    expect(items.map((item) => JSON.parse(item.source))).toEqual([{ prompt: "first" }, { prompt: "second" }]);
  });

  it("keeps JSON array item sources aligned with the original text so queue removal can find them", () => {
    const source = `[
  {
    "prompt": "first"
  },
  {
    "prompt": "second"
  }
]`;

    const items = splitImportedProjectSources(source);

    expect(items).toHaveLength(2);
    expect(items.map((item) => item.source)).toEqual([
      `{
    "prompt": "first"
  }`,
      `{
    "prompt": "second"
  }`,
    ]);
    expect(items.map((item) => item.start)).toEqual([4, 35]);
    expect(items.map((item) => item.end)).toEqual([31, 63]);
  });

  it("keeps JSON array spans aligned when primitive items are mixed in", () => {
    const source = '[{"prompt":"first"},123,{"prompt":"second"}]';

    const items = splitImportedProjectSources(source);

    expect(items).toHaveLength(2);
    expect(items.map((item) => item.source)).toEqual(['{"prompt":"first"}', '{"prompt":"second"}']);
    expect(items.map((item) => item.start)).toEqual([1, 24]);
  });

  it("keeps spans distinct for repeated JSON array objects", () => {
    const source = '[{"prompt":"same"},{"prompt":"same"}]';

    const items = splitImportedProjectSources(source);

    expect(items).toHaveLength(2);
    expect(items.map((item) => item.start)).toEqual([1, 19]);
    expect(items.map((item) => item.end)).toEqual([18, 36]);
  });

  it("ignores nested arrays as top-level JSON array import items", () => {
    const source = '[[{"prompt":"nested"}],{"prompt":"plain"}]';

    const items = splitImportedProjectSources(source);

    expect(items).toHaveLength(1);
    expect(items[0]?.source).toBe('{"prompt":"plain"}');
    expect(items[0]?.start).toBe(23);
  });

  it("does not extract URLs from skipped JSON array items", () => {
    const sources = [
      '["https://example.com/inside-string"]',
      '[[{"url":"https://example.com/inside-nested-array"}]]',
    ];

    for (const source of sources) {
      expect(splitImportedProjectSources(source)).toEqual([]);
    }
  });

  it("keeps a complete JSON object as one JSON item with its source span", () => {
    const source = '  {"prompt":"hello","input":{"image_url":"https://example.com/image.png"}}  ';

    const items = splitImportedProjectSources(source);

    expect(items).toHaveLength(1);
    expect(items[0]?.kind).toBe("json");
    expect(items[0]?.source).toBe('{"prompt":"hello","input":{"image_url":"https://example.com/image.png"}}');
    expect(items[0]?.start).toBe(2);
    expect(items[0]?.end).toBe(source.length - 2);
  });

  it("does not extract URLs from JSON spans as separate URL items", () => {
    const source = `before {"prompt":"hello","image_url":"https://example.com/image.png"} after ${falShareUrl(SHARE_A)}`;

    const items = splitImportedProjectSources(source);

    expect(items.map((item) => item.kind)).toEqual(["json", "url"]);
    expect(items[0]?.source).toBe('{"prompt":"hello","image_url":"https://example.com/image.png"}');
    expect(items[1]?.source).toBe(falShareUrl(SHARE_A));
  });

  it("keeps a fal SDK snippet as one text item instead of splitting nested URLs", () => {
    const source = `import { fal } from "@fal-ai/client";
fal.subscribe("fal-ai/kling-video/v3/pro/image-to-video", {
  input: {
    prompt: "hello",
    image_url: "https://example.com/image.png"
  }
});`;

    const items = splitImportedProjectSources(source);

    expect(items).toHaveLength(1);
    expect(items[0]?.kind).toBe("text");
    expect(items[0]?.source).toBe(source);
  });
});

describe("parseImportedProjectSources", () => {
  it("keeps the original source on drafts that do not already have one", () => {
    const source = "https://example.test/project?id=1";
    const drafts = applyImportedProjectSource([importedDraft()], ` ${source} `);

    expect(drafts[0]?.importSource).toBe(source);
  });

  it("does not overwrite an existing import source", () => {
    const drafts = applyImportedProjectSource([importedDraft({ importSource: "kept" })], "replacement");

    expect(drafts[0]?.importSource).toBe("kept");
  });

  it("parses multiple JSON items into multiple drafts", async () => {
    const drafts = await parseImportedProjectSources(
      JSON.stringify([
        {
          input: {
            prompt: "first prompt",
            image_url: "https://example.com/first.png",
          },
        },
        {
          input: {
            prompt: "second prompt",
            image_url: "https://example.com/second.png",
          },
        },
      ]),
    );

    expect(drafts).toHaveLength(2);
    expect(drafts.map((draft) => draft.customFields.find((field) => field.label === "提示词")?.value)).toEqual([
      "first prompt",
      "second prompt",
    ]);
  });

  it("rejects unsupported URLs before attempting source parsing", async () => {
    await expect(parseImportedProjectSources("https://example.com/project?id=123")).rejects.toThrow("不支持的链接");
  });

  it("rejects import text that contains API credentials", async () => {
    await expect(
      parseImportedProjectSources(
        '{"AccessKeyId":"AKLT1234567890abcdefghijkl","SecretAccessKey":"super-secret-value"}',
      ),
    ).rejects.toThrow("导入内容包含密钥或登录凭证");
  });
});
