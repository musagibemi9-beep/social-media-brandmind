import {blank,layer,template,templateNames,type Design,type Layer} from "./model";
export const extraTemplates=[
 {name:"Product launch",category:"Sales",label:"MEET THE NEW",title:"Introducing\nyour next thing.",sub:"Discover the collection.",cta:"EXPLORE NOW",bg:"#132a4c",ink:"#ffffff",accent:"#60d6bd",style:"photo"},
 {name:"Weekend offer",category:"Sales",label:"WEEKEND SPECIAL",title:"Made for\nthe weekend.",sub:"Add your offer and dates.",cta:"SHOP NOW",bg:"#f6eaca",ink:"#172b38",accent:"#f2a349",style:"bold"},
 {name:"Event invitation",category:"Events",label:"YOU ARE INVITED",title:"Save the\ndate.",sub:"Date • Time • Venue",cta:"REGISTER",bg:"#192624",ink:"#f6f2dc",accent:"#b4c9a2",style:"minimal"},
 {name:"Birthday greeting",category:"Events",label:"A SPECIAL DAY",title:"Happy\nbirthday!",sub:"Wishing you a wonderful year.",cta:"CELEBRATE",bg:"#fce6ed",ink:"#692d57",accent:"#ef9cbf",style:"bold"},
 {name:"Customer story",category:"Trust",label:"CUSTOMER STORY",title:"Real people.\nReal stories.",sub:"Add an approved testimonial.",cta:"READ MORE",bg:"#e9f2f8",ink:"#16324e",accent:"#779fc2",style:"photo"},
 {name:"Educational tips",category:"Education",label:"QUICK GUIDE",title:"3 things\nto know.",sub:"Add your key learning points.",cta:"SAVE THIS",bg:"#122f38",ink:"#ffffff",accent:"#60c6c1",style:"minimal"},
 {name:"Job announcement",category:"Business",label:"WE ARE HIRING",title:"Join\nour team.",sub:"Add role and application details.",cta:"APPLY NOW",bg:"#e7eefa",ink:"#142b55",accent:"#7ca3f7",style:"bold"},
 {name:"Community impact",category:"Trust",label:"OUR IMPACT",title:"Together,\nwe grow.",sub:"Share a verified community story.",cta:"LEARN MORE",bg:"#2c3b2a",ink:"#fff8e8",accent:"#d6bd75",style:"photo"},
 {name:"Thought leadership",category:"Business",label:"PERSPECTIVE",title:"A better way\nto think.",sub:"Add your main insight.",cta:"READ THE POST",bg:"#edf0ea",ink:"#243a35",accent:"#8da991",style:"minimal"},
 {name:"New service",category:"Sales",label:"WHAT'S NEW",title:"Built around\nyour needs.",sub:"Introduce your service.",cta:"GET IN TOUCH",bg:"#292044",ink:"#f8f5ff",accent:"#a993f4",style:"photo"},
 {name:"Question of the day",category:"Engagement",label:"LET'S TALK",title:"What do\nyou think?",sub:"Add a question for your audience.",cta:"COMMENT BELOW",bg:"#fae9d8",ink:"#4c2e1d",accent:"#ec9664",style:"bold"},
 {name:"Animated announcement",category:"Motion",label:"COMING SOON",title:"Get ready\nfor more.",sub:"Make your next announcement.",cta:"FOLLOW US",bg:"#0d2040",ink:"#ffffff",accent:"#65d6ff",style:"motion"},
] as const;
export const templateCatalog=[...templateNames.map((name,i)=>({name,category:"Essentials",label:["NEW IDEAS","MAKE IT HAPPEN","A GOOD STORY","YOUR STORY","＋"][i],bg:["#10294b","#f4c15d","#f0f3f8","#132c47","#ffffff"][i],ink:["#fff","#14264e","#142642","#fff","#142642"][i],accent:"#6b98e5"})),...extraTemplates];
export function studioTemplate(name:string,w:number,h:number):Design{
 const t=extraTemplates.find(t=>t.name===name);if(!t)return template(name,w,h);
 const d=blank(w,h),u=Math.min(w,h),x=w*.08,ww=w*.84;
 d.name=t.name;d.background=t.bg;
 const text=(s:string,y:number,size:number,bold=false,p:Partial<Layer>={})=>layer("text",{name:bold?"Headline":"Copy",text:s,x,y,w:ww,h:h*.24,fontSize:u*size,bold,fill:t.ink,...p});
 const headlineY=t.style==="photo"?h*.48:h*.30;
 if(t.style==="photo")d.layers.push(layer("rect",{name:"Replace with photo",x,y:h*.07,w:ww,h:h*.33,fill:t.accent,radius:u*.024}));
 else d.layers.push(layer("ellipse",{name:"Accent shape",x:w*.70,y:-h*.08,w:u*.58,h:u*.58,fill:t.accent,opacity:.8}));
 d.layers.push(text(t.label,t.style==="photo"?h*.43:h*.16,.032,true,{name:"Category"}),text(t.title,headlineY,.079,true,{motionIn:t.style==="motion"?"rise":"none",motionStart:t.style==="motion"?.35:0}),text(t.sub,h*.73,.033,false,{motionIn:t.style==="motion"?"fade":"none",motionStart:t.style==="motion"?.8:0}),layer("rect",{name:"Action button",x,y:h*.88,w:Math.min(ww,Math.max(w*.38,t.cta.length*u*.024)),h:h*.065,fill:t.accent,radius:u*.009}),text(t.cta,h*.891,.027,true,{x:x+u*.018,w:ww-u*.025,fill:t.bg,motionIn:t.style==="motion"?"fade":"none"}));
 return d;
}
