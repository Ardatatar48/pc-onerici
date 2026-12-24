const React=require('react');
const mk=n=>{const C=p=>React.createElement(n,p,p.children);C.displayName=n;return C;};
const opened=[];
class AV{constructor(v){this.v=v}}
const anim={start:cb=>cb&&cb()};
module.exports={View:mk('View'),Text:mk('Text'),TextInput:mk('TextInput'),TouchableOpacity:mk('TouchableOpacity'),ScrollView:mk('ScrollView'),
ActivityIndicator:mk('ActivityIndicator'),Switch:mk('Switch'),StatusBar:Object.assign(mk('StatusBar'),{currentHeight:24}),Image:mk('Image'),
Linking:{openURL:async u=>{opened.push(u);}, _opened:opened},StyleSheet:{create:s=>s},Platform:{OS:'android'},
AppState:{addEventListener:()=>({remove(){}})},
Animated:{View:mk('AnimatedView'),Value:AV,spring:()=>anim,timing:()=>anim}};
