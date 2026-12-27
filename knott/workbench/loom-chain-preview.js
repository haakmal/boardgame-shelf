import {mountChainView} from '../../fabric/weaves/chain-view.js?v=04.20.9';
export function mountChainPreview(options){return mountChainView({...options,writer:options.knott,presentation:'preview',showBack:false});}
