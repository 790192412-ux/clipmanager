export type ActivePane = 'files' | 'segments';

let activePane: ActivePane = 'files';

export function setActivePane(pane: ActivePane) {
  activePane = pane;
}

export function getActivePane() {
  return activePane;
}
