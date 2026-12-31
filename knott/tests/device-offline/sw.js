// Stable 1.5.0 cache revision.
import {attachOfflineShell} from '../../core/offline-shell.js?v=1.4.0';
import {version,assets} from './shell-assets.js';
attachOfflineShell(self,{version,assets});
