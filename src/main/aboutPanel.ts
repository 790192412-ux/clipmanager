import type { AboutPanelOptionsOptions } from 'electron';
// eslint-disable-next-line import/no-extraneous-dependencies
import { app } from 'electron';

import { appDisplayName, copyrightYear } from '../common/brand.js';
import { isLinux } from './util.js';


// eslint-disable-next-line import/prefer-default-export
export function getAboutPanelOptions() {
  const appVersion = app.getVersion();

  const aboutPanelLines = [
    'Personal build based on LosslessCut by Mikael Finstad (GPL-2.0-only)',
    '',
    `LosslessCut © 2016-${copyrightYear} Mikael Finstad`,
    'ClipManager modifications © 2026 梦生',
    '源码 / Source: https://github.com/790192412-ux/clipmanager',
  ];

  const aboutPanelOptions: AboutPanelOptionsOptions = {
    applicationName: appDisplayName,
    copyright: aboutPanelLines.join('\n'),
    version: '', // not very useful (supported on MacOS only, and same as applicationVersion)
  };

  // https://github.com/electron/electron/issues/18918
  if (isLinux) {
    aboutPanelOptions.applicationVersion = appVersion;
  }

  return aboutPanelOptions;
}
