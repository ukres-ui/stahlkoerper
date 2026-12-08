/**
 * Vibration where the browser supports it. iPhone Safari has no vibration API; since iOS 17.4
 * toggling a native switch gives a short tap, which is used as a best effort replacement.
 */

let enabled = true;
let switchLabel: HTMLLabelElement | undefined;

export function setHapticsEnabled(value: boolean) {
  enabled = value;
}

function switchTap() {
  if (!switchLabel) {
    const label = document.createElement('label');
    label.setAttribute('aria-hidden', 'true');
    label.style.cssText = 'position:fixed;left:-100px;top:-100px;width:1px;height:1px;overflow:hidden;';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.tabIndex = -1;
    input.setAttribute('switch', '');
    label.appendChild(input);
    document.body.appendChild(label);
    switchLabel = label;
  }
  switchLabel.click();
}

export function vibrate(pattern: number | number[]) {
  if (!enabled) return;
  try {
    if (typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
    else switchTap();
  } catch {
    /* vibration is optional */
  }
}

export const haptics = {
  tap: () => vibrate(12),
  rep: () => vibrate(30),
  success: () => vibrate([40, 60, 90]),
  record: () => vibrate([90, 60, 90, 60, 220]),
  warning: () => vibrate([20, 40, 20]),
};
