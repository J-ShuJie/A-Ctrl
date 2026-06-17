export interface ManualStepDefinition {
  title: string;
  body: string;
}

export interface ManualImageDefinition {
  src: string;
  alt: string;
}

export interface ManualArticleDefinition {
  id: string;
  title: string;
  steps: ManualStepDefinition[];
  images?: ManualImageDefinition[];
  keywords?: string[];
}

export interface ManualSectionDefinition {
  id: string;
  title: string;
  articles: ManualArticleDefinition[];
  keywords?: string[];
}

export const MANUAL_SECTIONS: ManualSectionDefinition[] = [
  {
    id: "overview",
    title: "认识 A-Ctrl",
    keywords: ["软件定位", "文件夹", "集合", "项目"],
    articles: [
      {
        id: "what-is-actrl",
        title: "A-Ctrl 用来做什么",
        keywords: ["归档", "生成记录", "设计资料"],
        steps: [
          {
            title: "整理生成记录",
            body: "把提示词、输入素材、生成结果、请求信息和备注保存成项目。",
          },
          {
            title: "建立归档结构",
            body: "用文件夹承接长期分类，用集合整理同一批项目。",
          },
          {
            title: "方便复盘和导出",
            body: "之后可以通过搜索、筛选、详情页和导出找回需要的记录。",
          },
        ],
      },
      {
        id: "core-objects",
        title: "文件夹、集合和项目",
        keywords: ["层级", "结构", "对象"],
        steps: [
          {
            title: "文件夹",
            body: "文件夹适合放长期分类，例如客户、主题、平台或资料类型。",
          },
          {
            title: "集合",
            body: "集合适合放同一文件夹内的一批相关项目，例如一轮方案或一次测试。",
          },
          {
            title: "项目",
            body: "项目是最小归档单位，保存名称、图标、颜色、字段、素材和结果。",
          },
        ],
      },
    ],
  },
  {
    id: "quick-start",
    title: "快速上手",
    keywords: ["添加项目", "新建项目", "详情页", "编辑"],
    articles: [
      {
        id: "create-first-item",
        title: "建立第一条项目记录",
        keywords: ["项目", "详情", "归档"],
        steps: [
          {
            title: "选择位置",
            body: "在左侧选择要整理的文件夹，或者先新建文件夹。",
          },
          {
            title: "添加项目",
            body: "点击添加项目，填写名称、图标、颜色和需要归档的内容。",
          },
          {
            title: "确认详情",
            body: "保存后，详情页会按照新建时提交的结构显示。",
          },
        ],
      },
      {
        id: "edit-and-review",
        title: "编辑和查看详情",
        keywords: ["编辑", "详情页", "保存"],
        steps: [
          {
            title: "打开项目",
            body: "在项目列表或文件夹树中选择项目，打开右侧详情页。",
          },
          {
            title: "进入编辑",
            body: "点击编辑当前项目详细信息，回到和新建项目一致的编辑结构。",
          },
          {
            title: "保存修改",
            body: "保存后，详情页会按照编辑时提交的结构刷新。",
          },
        ],
      },
    ],
  },
  {
    id: "project-detail",
    title: "项目详情",
    keywords: ["详情页", "字段", "输入素材", "结果", "自定义字段"],
    articles: [
      {
        id: "understand-detail-fields",
        title: "理解详情页内容",
        keywords: ["字段", "素材", "结果"],
        steps: [
          {
            title: "主信息",
            body: "名称、位置、图标和颜色用于快速识别项目。",
          },
          {
            title: "输入和结果",
            body: "输入素材保存参考内容，结果保存最终产出。",
          },
          {
            title: "时间和字段",
            body: "时间节点、模型、花费、备注和自定义字段用于复盘。",
          },
        ],
      },
      {
        id: "custom-fields",
        title: "补充自定义字段",
        keywords: ["自定义字段", "子条目", "编辑"],
        steps: [
          {
            title: "进入编辑",
            body: "打开项目后，点击编辑当前项目详细信息。",
          },
          {
            title: "添加字段",
            body: "在自定义字段区域添加字段、条目或子条目。",
          },
          {
            title: "保存结构",
            body: "保存后，详情页会按照新的字段结构显示。",
          },
        ],
      },
      {
        id: "assets-and-results",
        title: "整理素材和结果",
        keywords: ["输入", "结果", "素材", "文件"],
        steps: [
          {
            title: "补充来源",
            body: "为输入素材或结果补充本地路径、URL 或说明。",
          },
          {
            title: "命名文件",
            body: "给输入素材和结果使用容易识别的名称。",
          },
          {
            title: "保存复查",
            body: "保存后回到详情页，确认素材和结果位置正确。",
          },
        ],
      },
    ],
  },
  {
    id: "import-guides",
    title: "导入教程",
    keywords: ["导入", "分享链接", "小云雀", "FAL", "JSON", ".actrl"],
    articles: [
      {
        id: "xiaoyunque-share",
        title: "小云雀分享页",
        images: [
          {
            src: "/manual/xiaoyunque-share-entry.png",
            alt: "小云雀分享入口示例",
          },
        ],
        steps: [
          {
            title: "方式一",
            body: "方式一：在历史记录里点击标记 1 的更多按钮，再点击标记 2 的分享。",
          },
          {
            title: "方式二",
            body: "方式二：在当前项目内容区点击标记 A 的分享按钮。",
          },
          {
            title: "回到 A-Ctrl",
            body: "拿到分享链接后，回到 A-Ctrl，选择 文件 > 导入。",
          },
        ],
      },
      {
        id: "fal-share",
        title: "FAL 分享链接",
        images: [
          {
            src: "/manual/fal-open-recent-history.png",
            alt: "FAL 打开最近历史示例",
          },
          {
            src: "/manual/fal-select-history-record.png",
            alt: "FAL 选择历史记录示例",
          },
          {
            src: "/manual/fal-share-request.png",
            alt: "FAL 分享请求示例",
          },
        ],
        steps: [
          {
            title: "打开历史",
            body: "在 FAL 首页点击标记 1 的 Generate，再点击标记 2 的 Recent History。",
          },
          {
            title: "选择记录",
            body: "在 Recent History 里点击标记 3 的生成记录。",
          },
          {
            title: "复制分享链接",
            body: "在右侧 Request 面板底部点击标记 4 的 Share，复制分享链接。",
          },
          {
            title: "回到 A-Ctrl",
            body: "拿到分享链接后，回到 A-Ctrl，选择 文件 > 导入。",
          },
        ],
      },
      {
        id: "import-json-file",
        title: "导入 JSON 文件",
        keywords: ["JSON", "文件导入", "解析"],
        steps: [
          {
            title: "打开导入",
            body: "选择导入，切换到文件导入。",
          },
          {
            title: "选择文件",
            body: "选择需要归档的 JSON 文件，等待软件解析。",
          },
          {
            title: "检查草稿",
            body: "解析完成后，检查新建项目里的字段、素材和结果。",
          },
          {
            title: "保存项目",
            body: "确认内容无误后保存，项目会进入当前工作区。",
          },
        ],
      },
      {
        id: "import-fallback",
        title: "导入失败时处理",
        keywords: ["导入失败", "手动填写", "解析失败"],
        steps: [
          {
            title: "保留原文",
            body: "如果解析失败，先保留原始链接、代码或文件内容。",
          },
          {
            title: "手动新建",
            body: "新建项目，把能确认的信息填入对应字段。",
          },
          {
            title: "补充素材",
            body: "把缺失的来源、输入素材或结果文件补进去。",
          },
          {
            title: "保存复查",
            body: "保存后在详情页检查结构是否正确。",
          },
        ],
      },
    ],
  },
  {
    id: "organizing",
    title: "文件整理",
    keywords: ["文件夹", "集合", "移动", "排序", "星标", "回收站"],
    articles: [
      {
        id: "organize-folders",
        title: "整理文件夹和项目",
        steps: [
          {
            title: "新建文件夹",
            body: "在左侧文件夹区域新建文件夹，用它承接同一类项目。",
          },
          {
            title: "移动内容",
            body: "通过项目、文件夹或集合的操作菜单，把内容移动到目标位置。",
          },
          {
            title: "调整排序",
            body: "使用标题栏里的排序方式切换手动排序、名称排序或时间排序。",
          },
        ],
      },
      {
        id: "use-collections",
        title: "使用集合整理一批项目",
        keywords: ["集合", "批次", "阶段"],
        steps: [
          {
            title: "选择文件夹",
            body: "先进入承接这批项目的文件夹。",
          },
          {
            title: "新建集合",
            body: "新建集合，用它归集同一阶段、同一轮次或同一主题的项目。",
          },
          {
            title: "移动项目",
            body: "通过项目操作菜单，把相关项目移动到目标集合。",
          },
        ],
      },
      {
        id: "star-and-trash",
        title: "星标和回收站",
        keywords: ["星标", "删除", "恢复"],
        steps: [
          {
            title: "标记重要项目",
            body: "对需要频繁回看的项目使用星标。",
          },
          {
            title: "删除到回收站",
            body: "删除文件夹、集合或项目后，内容会先进入回收站。",
          },
          {
            title: "恢复或彻底删除",
            body: "在设置的回收站管理中，可以恢复内容或彻底删除。",
          },
        ],
      },
    ],
  },
  {
    id: "search-filter",
    title: "搜索与筛选",
    keywords: ["搜索", "筛选", "查找", "时间", "字段"],
    articles: [
      {
        id: "search-workspace",
        title: "搜索工作区内容",
        keywords: ["搜索", "项目", "文件夹", "集合"],
        steps: [
          {
            title: "打开搜索",
            body: "点击标题栏搜索入口，打开搜索面板。",
          },
          {
            title: "输入关键词",
            body: "搜索会匹配文件夹、集合、项目和已有记录内容。",
          },
          {
            title: "打开结果",
            body: "点击搜索结果，软件会定位到对应项目或位置。",
          },
        ],
      },
      {
        id: "filter-projects",
        title: "使用项目内容筛选",
        keywords: ["筛选", "时间", "字段", "类型"],
        steps: [
          {
            title: "打开筛选",
            body: "点击标题栏筛选入口，打开项目内容筛选。",
          },
          {
            title: "设置条件",
            body: "按时间、类型或字段条件缩小当前项目列表。",
          },
          {
            title: "清空筛选",
            body: "不再需要时，点击取消筛选或清空筛选。",
          },
        ],
      },
    ],
  },
  {
    id: "icons-colors",
    title: "图标与颜色",
    keywords: ["图标", "颜色", "Lucide", "常用颜色"],
    articles: [
      {
        id: "favorite-icons-colors",
        title: "管理常用图标和颜色",
        steps: [
          {
            title: "打开设置",
            body: "打开设置里的图标与颜色，维护常用图标和常用颜色。",
          },
          {
            title: "选择快速图标",
            body: "新建或重命名文件夹、集合、项目时，可以直接使用常用图标。",
          },
          {
            title: "添加自选颜色",
            body: "在图标选择器里点击彩色方块，使用自定义颜色弹窗保存当前颜色。",
          },
        ],
      },
      {
        id: "choose-object-icon-color",
        title: "给对象选择图标和颜色",
        keywords: ["自动颜色", "自选颜色", "对象图标"],
        steps: [
          {
            title: "打开对象编辑",
            body: "在新建、重命名或编辑对象时，打开图标选择器。",
          },
          {
            title: "选择图标",
            body: "从常用图标中选择，或者进入设置维护更多 Lucide 图标。",
          },
          {
            title: "选择颜色",
            body: "使用常用颜色、自动颜色或自选颜色为当前对象设置颜色。",
          },
        ],
      },
    ],
  },
  {
    id: "appearance-settings",
    title: "界面与设置",
    keywords: ["设置", "界面方案", "密度", "字号", "圆角", "搜索"],
    articles: [
      {
        id: "change-interface-preset",
        title: "调整界面方案",
        keywords: ["外观", "预案", "本地调整"],
        steps: [
          {
            title: "打开设置",
            body: "进入设置里的界面区域。",
          },
          {
            title: "选择界面方案",
            body: "在界面方案中选择当前要启用的外观预案。",
          },
          {
            title: "调整本地偏好",
            body: "按需要修改密度、字号和圆角，这些调整会叠加在当前方案上。",
          },
        ],
      },
      {
        id: "search-settings-and-manual",
        title: "搜索设置和手册",
        keywords: ["设置搜索", "使用手册", "搜索"],
        steps: [
          {
            title: "使用设置搜索",
            body: "在设置左侧搜索框输入关键词，查找设置项或手册内容。",
          },
          {
            title: "打开结果",
            body: "点击搜索结果，设置会跳转到对应区域或手册章节。",
          },
          {
            title: "查看大纲",
            body: "在使用手册中打开大纲，可以快速切换不同章节。",
          },
        ],
      },
    ],
  },
  {
    id: "advanced-tools",
    title: "高级功能",
    keywords: ["对比视图", "素材复用", "重复检测"],
    articles: [
      {
        id: "compare-view",
        title: "使用对比视图",
        keywords: ["对比视图", "比较"],
        steps: [
          {
            title: "打开对比视图",
            body: "在标题栏打开对比视图。",
          },
          {
            title: "选择两侧内容",
            body: "在两侧分别打开需要比较的项目或列表。",
          },
          {
            title: "退出对比视图",
            body: "比较完成后，点击退出对比视图回到普通工作区。",
          },
        ],
      },
      {
        id: "asset-reuse",
        title: "查看素材复用",
        keywords: ["素材复用", "使用次数"],
        steps: [
          {
            title: "打开素材复用",
            body: "在标题栏打开素材复用。",
          },
          {
            title: "查看使用次数",
            body: "按素材查看出现次数和关联项目。",
          },
          {
            title: "定位项目",
            body: "需要时从复用记录打开对应项目。",
          },
        ],
      },
      {
        id: "duplicate-detection",
        title: "运行重复检测",
        keywords: ["重复检测", "重复项目"],
        steps: [
          {
            title: "打开重复检测",
            body: "在标题栏打开重复检测。",
          },
          {
            title: "查看分组",
            body: "检查疑似重复的项目组。",
          },
          {
            title: "处理结果",
            body: "确认后再移动、删除或保留项目。",
          },
        ],
      },
    ],
  },
  {
    id: "export-backup",
    title: "导出备份",
    keywords: ["导出", "备份", ".actrl", "储存管理", "Word", "媒体"],
    articles: [
      {
        id: "export-current-project",
        title: "导出当前项目",
        keywords: ["项目导出", "Word", "媒体"],
        steps: [
          {
            title: "打开项目",
            body: "选择需要导出的项目，确认详情页内容正确。",
          },
          {
            title: "打开导出",
            body: "点击导出，选择工程包、Word 或媒体导出类型。",
          },
          {
            title: "选择位置",
            body: "确认导出路径后开始导出。",
          },
        ],
      },
      {
        id: "system-export",
        title: "系统级导出",
        steps: [
          {
            title: "设置默认导出位置",
            body: "在储存管理里选择默认导出位置，之后导出会优先使用这里。",
          },
          {
            title: "导出系统包",
            body: "使用导出 .actrl 保存可恢复的软件数据包。",
          },
          {
            title: "导出可读归档",
            body: "使用导出可读归档生成便于人工查看的备份内容。",
          },
        ],
      },
      {
        id: "choose-export-type",
        title: "选择导出类型",
        keywords: [".actrl", "Word", "媒体"],
        steps: [
          {
            title: "工程包",
            body: ".actrl 适合备份和迁移，保留可恢复的数据结构。",
          },
          {
            title: "Word",
            body: "Word 适合人工阅读、交付和复盘。",
          },
          {
            title: "媒体",
            body: "媒体导出适合只带走输入素材、结果文件或全部媒体。",
          },
        ],
      },
      {
        id: "export-troubleshooting",
        title: "导出失败时检查",
        keywords: ["导出失败", "路径", "文件"],
        steps: [
          {
            title: "检查位置",
            body: "确认导出路径存在且可以写入。",
          },
          {
            title: "检查文件",
            body: "确认需要导出的素材或结果仍然可访问。",
          },
          {
            title: "重新导出",
            body: "调整位置或内容后重新执行导出。",
          },
        ],
      },
    ],
  },
  {
    id: "trash-management",
    title: "回收站管理",
    keywords: ["回收站", "恢复", "彻底删除", "自动删除时间"],
    articles: [
      {
        id: "restore-trash-items",
        title: "恢复删除的内容",
        keywords: ["恢复", "删除"],
        steps: [
          {
            title: "打开回收站管理",
            body: "进入设置里的回收站管理。",
          },
          {
            title: "选择恢复",
            body: "对需要找回的内容执行恢复。",
          },
          {
            title: "回到原位置",
            body: "恢复后，内容会回到可继续整理的位置。",
          },
        ],
      },
      {
        id: "empty-trash",
        title: "彻底清理回收站",
        keywords: ["清空", "彻底删除", "释放空间"],
        steps: [
          {
            title: "检查内容",
            body: "清空前确认回收站里没有需要恢复的内容。",
          },
          {
            title: "执行清空",
            body: "点击立刻清空回收站释放空间。",
          },
          {
            title: "确认不可撤销",
            body: "彻底删除后不能撤销，确认前需要仔细检查。",
          },
        ],
      },
      {
        id: "auto-delete-trash",
        title: "设置自动删除时间",
        keywords: ["自动删除时间", "回收站"],
        steps: [
          {
            title: "进入回收站管理",
            body: "打开设置里的回收站管理。",
          },
          {
            title: "选择保留时间",
            body: "在自动删除时间里选择回收站内容保留多久。",
          },
          {
            title: "按需调整",
            body: "如果近期需要反复恢复内容，可以选择更长的保留时间。",
          },
        ],
      },
    ],
  },
];
