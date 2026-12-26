import {mountChainView} from '../../fabric/weaves/chain-view.js?v=04.20.3';
export function mountChainPreview(options){return mountChainView({...options,writer:options.knott});}
