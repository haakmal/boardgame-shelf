import {mountChainView} from '../../fabric/weaves/chain-view.js?v=1.1.0';
export function mountChainPreview(options){return mountChainView({...options,writer:options.knott,presentation:'preview',showBack:false});}
