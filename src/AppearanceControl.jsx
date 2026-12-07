import React,{useEffect,useId,useRef,useState} from 'react';
import {Sun,Moon,Monitor,Check} from 'lucide-react';
import {useTheme} from './ThemeProvider';

const choices=[['light','Light',Sun],['dark','Dark',Moon],['system','System',Monitor]];
export default function AppearanceControl({onOpen=()=>{}}){
 const {preference,theme,setPreference}=useTheme(),[open,setOpen]=useState(false),root=useRef(null),trigger=useRef(null),id=useId();
 const Icon=preference==='system'?Monitor:theme==='light'?Sun:Moon;
 useEffect(()=>{if(!open)return;const outside=e=>{if(!root.current?.contains(e.target))setOpen(false)},escape=e=>{if(e.key==='Escape'){e.stopPropagation();setOpen(false);trigger.current?.focus({preventScroll:true})}};document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape)}},[open]);
 return <div className="appearance-control" ref={root}><button type="button" ref={trigger} className="appearance-trigger" aria-label={`Change appearance. Current setting: ${preference}${preference==='system'?` (${theme})`:''}`} title="Change appearance" aria-expanded={open} aria-controls={open?id:undefined} onClick={()=>{if(!open)onOpen();setOpen(!open)}}><Icon size={19}/></button>{open&&<div className="appearance-menu" id={id}><span>Appearance</span><div role="group" aria-label="Color theme">{choices.map(([value,label,OptionIcon])=><button type="button" key={value} aria-pressed={preference===value} onClick={()=>{setPreference(value);setOpen(false);trigger.current?.focus({preventScroll:true})}}><OptionIcon size={17}/><span>{label}</span>{preference===value&&<Check size={15}/>}</button>)}</div><small>System follows your device setting.</small></div>}</div>;
}
