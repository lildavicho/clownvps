import{c as o,j as t,e as d,r as x,I as p}from"./index-U7v20CWb.js";/**
 * @license lucide-react v0.562.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const l=[["path",{d:"M8 2v4",key:"1cmpym"}],["path",{d:"M16 2v4",key:"4m81vk"}],["rect",{width:"18",height:"18",x:"3",y:"4",rx:"2",key:"1hopcy"}],["path",{d:"M3 10h18",key:"8toen8"}]],h=o("calendar",l);/**
 * @license lucide-react v0.562.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const y=[["path",{d:"M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0",key:"1nclc0"}],["circle",{cx:"12",cy:"12",r:"3",key:"1v7zrd"}]],k=o("eye",y),n=x.forwardRef(({className:a,value:c,onChange:e,...s},r)=>t.jsx(p,{ref:r,type:"date",value:c,onChange:i=>e==null?void 0:e(i.target.value),className:d("w-auto",a),...s}));n.displayName="DatePicker";const u=({startDate:a,endDate:c,onStartChange:e,onEndChange:s,className:r})=>t.jsxs("div",{className:d("flex items-center gap-2",r),children:[t.jsx(n,{value:a,onChange:e}),t.jsx("span",{className:"text-xs text-muted",children:"to"}),t.jsx(n,{value:c,onChange:s})]});export{h as C,u as D,k as E};
