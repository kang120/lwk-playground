export function photoPopupLayout(width, height) {
  const availableWidth = Math.max(100, width - 60);
  return { width: Math.min(350, availableWidth), maxHeight: Math.max(60, height - 56), frameHeight: Math.min(300, Math.max(40, height - 220)) };
}
