// Vitals 01.0 offline shell revision.
import {attachOfflineShell} from './knott/core/offline-shell.js?v=1.4.0';
import {version,assets} from './shell-assets.js';
attachOfflineShell(self,{version,assets});
