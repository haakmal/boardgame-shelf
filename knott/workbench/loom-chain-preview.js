import {mountChainView} from '../../fabric/weaves/chain-view.js?v=1.5.0-alpha.4';
export function mountChainPreview(options){return mountChainView({...options,writer:options.knott,presentation:'preview',showBack:false});}
