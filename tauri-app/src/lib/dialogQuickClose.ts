import { inject, type InjectionKey } from "vue";

export type DialogQuickCloseAction = () => void;
export type DialogQuickCloseRequester = (action: DialogQuickCloseAction) => void;

export const dialogQuickCloseRequesterKey: InjectionKey<DialogQuickCloseRequester> = Symbol("dialogQuickCloseRequester");

const backdropPointerStarts = new WeakMap<EventTarget, boolean>();

export function useDialogQuickCloseRequester() {
  return inject(dialogQuickCloseRequesterKey, (action: DialogQuickCloseAction) => action());
}

export function markBackdropPointerStart(event: PointerEvent) {
  const target = event.currentTarget;
  if (!target) {
    return;
  }

  backdropPointerStarts.set(target, event.target === target);
}

export function clearBackdropPointerStart(event: PointerEvent) {
  const target = event.currentTarget;
  if (target) {
    backdropPointerStarts.delete(target);
  }
}

export function requestBackdropQuickClose(
  event: PointerEvent,
  requestQuickClose: DialogQuickCloseRequester,
  closeAction: DialogQuickCloseAction,
) {
  const target = event.currentTarget;
  if (!target) {
    return;
  }

  const startedOnBackdrop = backdropPointerStarts.get(target) === true;
  backdropPointerStarts.delete(target);

  if (startedOnBackdrop && event.target === target) {
    requestQuickClose(closeAction);
  }
}

export function requestEscapeQuickClose(
  event: KeyboardEvent,
  requestQuickClose: DialogQuickCloseRequester,
  closeAction: DialogQuickCloseAction,
  active = true,
) {
  if (!active || event.key !== "Escape") {
    return;
  }

  event.preventDefault();
  requestQuickClose(closeAction);
}
