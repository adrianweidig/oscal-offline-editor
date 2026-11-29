import { type Concept, type Requirement, type Entity, type Relation, requirementCounts, fulfillment } from '../core/domain/concept';
import { statuses } from '../core/domain/model';
import { button, element } from './components/dom';
import { wb } from './i18n/de';
const namespace='http://www.w3.org/2000/svg';
let sequence=0;
export function svgElement<K extends keyof SVGElementTagNameMap>(tag:K,attrs:Record<string,string|number>={},text=''):SVGElementTagNameMap[K] {
  const node=document.createElementNS(namespace,tag);
  for(const [key,value]of Object.entries(attrs))node.setAttribute(key,String(value));
  if(text)node.textContent=text;return node;
}
const order=['fulfilled','partial','not-fulfilled','not-assessed','not-applicable'];
export function renderBars(host:HTMLElement,concept:Concept,requirements:Requirement[],choose?:(group:string,status:string)=>void,compact=false):void {
  const groups=requirementCounts(requirements), maximum=Math.max(1,...groups.map(g=>g.total)), prefix='bars-'+(++sequence), rowHeight=compact?42:76, chartWidth=compact?760:940, barStart=compact?190:230, barWidth=compact?500:620, barHeight=compact?18:30, chartHeight=Math.max(100,groups.length*rowHeight+(compact?38:48));
  const figure=element('figure','','chart-figure'), caption=element('figcaption',concept.ssp?wb.selfAssessment:wb.total);figure.append(caption);
  const counts=fulfillment(requirements), summary=element('p','','chart-summary');
  summary.textContent=counts.total+' '+wb.shown+' · '+concept.requirements.length+' '+wb.total;
  if(concept.ssp&&concept.baselineComplete)summary.textContent+=' · '+counts.fulfilled+' / '+counts.applicable+' '+wb.applicable+(counts.percent===null?'':' = '+counts.percent.toLocaleString('de',{maximumFractionDigits:1})+' %');
  figure.append(summary);
  if(!concept.baselineComplete)figure.append(element('p',wb.baselineMissing,'notice'));
  const scroll=element('div','','visual-scroll');scroll.tabIndex=0;scroll.setAttribute('role','region');scroll.setAttribute('aria-label',caption.textContent||wb.view.charts);
  const svg=svgElement('svg',{viewBox:'0 0 '+chartWidth+' '+chartHeight,width:chartWidth,height:chartHeight,role:choose?'group':'img','aria-label':caption.textContent||wb.view.charts});
  svg.append(svgElement('title',{},caption.textContent||wb.view.charts));
  const defs=svgElement('defs');
  for(const status of order) {
    const pattern=svgElement('pattern',{id:prefix+'-'+status,width:10,height:10,patternUnits:'userSpaceOnUse'});
    pattern.append(svgElement('rect',{width:10,height:10,class:'chart-fill-'+status}));
    if(status==='partial'||status==='not-applicable')pattern.append(svgElement('path',{d:'M-2,2 L2,-2 M0,10 L10,0 M8,12 L12,8',class:'chart-hatch'}));
    if(status==='not-fulfilled')pattern.append(svgElement('path',{d:'M2,2 L8,8 M8,2 L2,8',class:'chart-hatch'}));
    defs.append(pattern);
  }svg.append(defs);
  for(const n of [0,0.5,1]) {
    const x=barStart+n*barWidth;svg.append(svgElement('line',{x1:x,y1:24,x2:x,y2:Math.max(68,groups.length*rowHeight+20),class:'chart-grid'}));
    svg.append(svgElement('text',{x,y:16,'text-anchor':'middle',class:'chart-axis'},Math.round(maximum*n).toLocaleString('de')));
  }
  groups.forEach((group,i)=>{
    const y=(compact?28:36)+i*rowHeight, labelY=y+(compact?14:22), nameText=group.label.split(' / ').slice(-1)[0]||group.label;const label=nameText.length>(compact?23:27)?nameText.slice(0,compact?22:26)+'…':nameText;
    const name=svgElement('text',{x:8,y:labelY,class:'chart-group'},label);name.append(svgElement('title',{},group.label));svg.append(name);
    let x=barStart;
    const states=concept.ssp?order:['not-assessed'];
    for(const status of states) {
      const count=concept.ssp?group.statuses[status]:group.total;if(!count)continue;
      const width=count/maximum*barWidth, aria=group.label+' · '+(concept.ssp?statuses[status]:wb.total)+': '+count;
      const segment=svgElement('g',choose?{tabindex:0,role:'button','aria-label':aria}:{});
      segment.append(svgElement('title',{},aria),svgElement('rect',{x,y,width,height:barHeight,fill:'url(#'+prefix+'-'+status+')',class:'chart-segment'}));
      if(width>=28)segment.append(svgElement('text',{x:x+width/2,y:labelY,'text-anchor':'middle',class:'chart-number'},String(count)));
      if(choose){const act=()=>choose(group.key,concept.ssp?status:'');segment.addEventListener('click',act);segment.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();act();}});}
      svg.append(segment);x+=width;
    }
    svg.append(svgElement('text',{x:x+9,y:labelY,class:'chart-total'},String(group.total)));
    const details=concept.ssp?order.filter(k=>group.statuses[k]>0).map(k=>statuses[k]+': '+group.statuses[k]).join(' · '):group.total+' '+wb.total;
    if(!compact)svg.append(svgElement('text',{x:barStart,y:y+49,class:'chart-detail'},details));
  });
  scroll.append(svg);figure.append(scroll);
  if(concept.ssp){const legend=element('div','','chart-legend');for(const status of order){const count=groups.reduce((total,group)=>total+group.statuses[status],0);if(!count)continue;const item=element('span',statuses[status]+' · '+count,'chart-legend-item');item.prepend(element('i','',`chart-legend-swatch chart-legend-${status}`));legend.append(item);}figure.append(legend);}
  const table=element('table','','chart-table'), head=element('tr');head.append(element('th',wb.labels.group),element('th',wb.total));
  if(concept.ssp)for(const status of order)head.append(element('th',statuses[status]));
  const thead=element('thead');thead.append(head);const body=element('tbody');
  for(const group of groups){const row=element('tr');row.append(element('th',group.label),element('td',String(group.total)));if(concept.ssp)for(const status of order)row.append(element('td',String(group.statuses[status])));body.append(row);}
  table.append(element('caption',wb.view.charts+' – Zahlen','sr-only'),thead,body);
  const detail=element('details','','chart-data');detail.append(element('summary',wb.view.table),table);figure.append(detail);host.append(figure);
}
export interface GraphOptions { depth:number; type:string; zoom:number; selected:string; print?:boolean; choose?:(key:string)=>void }
interface GraphNode {key:string;title:string;kind:Entity['kind'];group?:string}
export function graphData(concept:Concept,requirements:Requirement[],options:GraphOptions):{nodes:GraphNode[];edges:Relation[];full:Relation[];aggregated:boolean} {
  const requirementKeys=new Set(requirements.map(r=>r.key)), allowed=new Set(concept.entities.filter(e=>e.kind!=='control'||requirementKeys.has(e.key)).map(e=>e.key));
  let edges=concept.relations.filter(e=>allowed.has(e.from)&&allowed.has(e.to)&&(!options.type||e.type===options.type));
  let keys=new Set<string>();
  if(options.selected&&allowed.has(options.selected)) {
    keys.add(options.selected);
    for(let depth=0;depth<options.depth;depth++){const next=new Set(keys);for(const e of edges)if(keys.has(e.from)||keys.has(e.to)){next.add(e.from);next.add(e.to);}keys=next;}
    edges=edges.filter(e=>keys.has(e.from)&&keys.has(e.to));
  }else if(requirements.length<concept.requirements.length) {
    keys=new Set(requirementKeys);
    let changed=true;while(changed){changed=false;for(const e of edges)if(e.type!=='reference'&&(keys.has(e.from)||keys.has(e.to))){if(!keys.has(e.from)||!keys.has(e.to))changed=true;keys.add(e.from);keys.add(e.to);}}
    edges=edges.filter(e=>keys.has(e.from)&&keys.has(e.to));
  }else {keys=new Set([...requirementKeys,...edges.flatMap(e=>[e.from,e.to])]);}
  const full=edges;
  let nodes:GraphNode[]=concept.entities.filter(e=>keys.has(e.key)).map(e=>({key:e.key,title:(e.kind==='control'?e.id+' · ':'')+e.title,kind:e.kind}));
  if(options.print)nodes=nodes.filter(n=>['control','component','implementation','observation','evidence','finding','risk','action','task','mapping'].includes(n.kind));
  const visibleKeys=new Set(nodes.map(n=>n.key));edges=edges.filter(e=>visibleKeys.has(e.from)&&visibleKeys.has(e.to));
  let aggregated=nodes.length>(options.print?12:200);
  if(aggregated) {
    const buckets=new Map<string,GraphNode>(), aliases=new Map<string,string>(), count=new Map<string,number>(), controls=new Map(requirements.map(r=>[r.key,r]));
    for(const node of nodes) {
      const control=controls.get(node.key), key=control&&!options.print?'group::'+control.groupId:'kind::'+node.kind, title=control&&!options.print?(control.group.split(' / ').slice(-1)[0]||control.group):wb.kinds[node.kind];
      aliases.set(node.key,key);count.set(key,(count.get(key)||0)+1);if(!buckets.has(key))buckets.set(key,{key,title,kind:node.kind,group:control?.groupId});
    }
    nodes=[...buckets.values()].map(n=>({...n,title:n.title+' ('+count.get(n.key)+')'}));
    edges=edges.map(e=>({...e,from:aliases.get(e.from)!,to:aliases.get(e.to)!})).filter(e=>e.from!==e.to);
    if(nodes.length>(options.print?40:200)) {
      const second=new Map<string,GraphNode>(), nextAliases=new Map<string,string>();
      for(const n of nodes){const key='kind::'+n.kind;nextAliases.set(n.key,key);if(!second.has(key))second.set(key,{key,title:wb.kinds[n.kind],kind:n.kind});}
      nodes=[...second.values()];edges=edges.map(e=>({...e,from:nextAliases.get(e.from)!,to:nextAliases.get(e.to)!})).filter(e=>e.from!==e.to);
    }
  }
  return {nodes,edges:[...new Map(edges.map(e=>[e.from+'|'+e.to+'|'+e.type,e])).values()],full,aggregated};
}
export function renderGraph(host:HTMLElement,concept:Concept,requirements:Requirement[],options:GraphOptions):void {
  const data=graphData(concept,requirements,options), lanes:Record<Entity['kind'],number>={document:0,profile:0,control:0,component:1,capability:1,implementation:1,system:1,inventory:1,parameter:1,party:1,role:1,plan:2,result:2,observation:2,evidence:2,finding:3,risk:3,action:4,task:4,mapping:0};
  const laneWidth=options.print?184:260,cardWidth=options.print?162:214;
  const positions=new Map<string,{x:number;y:number}>(), counts=[0,0,0,0,0];
  for(const node of data.nodes){const lane=lanes[node.kind], row=counts[lane]++;positions.set(node.key,{x:lane*laneWidth+16,y:row*82+48});}
  const height=Math.max(230,Math.max(...counts)*82+70), width=options.print?940:1320, prefix='graph-'+(++sequence);
  const figure=element('figure','','graph-figure');figure.append(element('figcaption',wb.view.graph),element('p',data.aggregated?wb.aggregate:wb.graphIntro,'subtle'));
  const scroll=element('div','','graph-viewport');scroll.tabIndex=0;scroll.setAttribute('role','region');scroll.setAttribute('aria-label',wb.view.graph);
  const svg=svgElement('svg',{viewBox:'0 0 '+width+' '+height,width:options.print?width:(options.zoom*100)+'%',height:Math.round(height*options.zoom),'aria-label':wb.view.graph});
  svg.append(svgElement('title',{},wb.view.graph));
  const defs=svgElement('defs'), marker=svgElement('marker',{id:prefix+'-arrow',viewBox:'0 0 10 10',refX:9,refY:5,markerWidth:6,markerHeight:6,orient:'auto-start-reverse'});
  marker.append(svgElement('path',{d:'M 0 0 L 10 5 L 0 10 z',class:'graph-arrow'}));defs.append(marker);svg.append(defs);
  const laneTitles=[wb.sections.requirements,wb.sections.implementation,wb.sections.assessments+' / '+wb.sections.evidence,wb.kinds.finding+' / '+wb.kinds.risk,wb.kinds.action];
  laneTitles.forEach((label,i)=>svg.append(svgElement('text',{x:i*laneWidth+16,y:24,class:'graph-lane-title'},options.print&&i===2?wb.sections.assessments:label)));
  for(const edge of data.edges) {
    const a=positions.get(edge.from)!,b=positions.get(edge.to)!;if(!a||!b)continue;
    const backwards=b.x<=a.x, startX=backwards?a.x:a.x+cardWidth, endX=backwards?b.x+cardWidth:b.x;
    const y1=a.y+27,y2=b.y+27, bend=backwards?40:22;
    const path=svgElement('path',{d:'M'+startX+','+y1+' C'+(startX+(backwards?-bend:bend))+','+y1+' '+(endX+(backwards?bend:-bend))+','+y2+' '+endX+','+y2,class:'graph-edge graph-edge-'+edge.type,'marker-end':'url(#'+prefix+'-arrow)'});
    path.append(svgElement('title',{},edge.label));svg.append(path);
    if(data.edges.length<12&&!options.print)svg.append(svgElement('text',{x:(startX+endX)/2,y:(y1+y2)/2-7,'text-anchor':'middle',class:'graph-edge-label'},edge.label));
  }
  for(const node of data.nodes) {
    const p=positions.get(node.key)!, g=svgElement('g',{transform:'translate('+p.x+' '+p.y+')',...(options.choose?{tabindex:0,role:'button','aria-label':node.title}:{})});
    g.append(svgElement('title',{},node.title),svgElement('rect',{width:cardWidth,height:57,rx:8,class:'graph-node graph-node-'+node.kind+(options.selected===node.key?' graph-selected':'')}));
    const length=options.print?20:27, lines=node.title.match(new RegExp('.{1,'+length+'}(?:\\s|$)|.{1,'+length+'}','g'))||[node.title];
    g.append(svgElement('text',{x:10,y:23,class:'graph-node-label'},lines[0].trim()),svgElement('text',{x:10,y:43,class:'graph-node-label'},(lines.slice(1).join('').length>length?lines.slice(1).join('').slice(0,length-1)+'…':lines.slice(1).join('')).trim()));
    if(options.choose){const act=()=>options.choose!(node.key);g.addEventListener('click',act);g.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();act();}});}
    svg.append(g);
  }
  if(!data.nodes.length)figure.append(element('p',wb.noRows));scroll.append(svg);figure.append(scroll);
  const details=element('details','','relationship-table');details.open=!!options.print;
  details.append(element('summary',wb.relationTable));
  const table=element('table'), head=element('thead'), tr=element('tr');for(const title of [wb.from,wb.relation,wb.to])tr.append(element('th',title));head.append(tr);
  const body=element('tbody'), entities=new Map(concept.entities.map(e=>[e.key,e]));let shown=0, limit=options.print?Number.MAX_SAFE_INTEGER:100;
  const full=data.full;
  const show=():void=>{for(const e of full.slice(shown,limit)){const row=element('tr');for(const key of ['from','label','to'] as const){const cell=element('td');if(key==='label')cell.textContent=e.label;else{const entity=entities.get(e[key]),label=entity?((entity.kind==='control'?entity.id+' · ':'')+entity.title+' · '+entity.doc.name):e[key];if(options.choose)cell.append(button(label,()=>options.choose!(e[key])));else cell.textContent=label;}row.append(cell);}body.append(row);}shown=Math.min(full.length,limit);};
  show();table.append(head,body);details.append(table);
  if(!options.print&&full.length>limit){const more=button(wb.more,()=>{limit+=100;show();more.hidden=shown>=full.length;});details.append(more);}
  figure.append(details);host.append(figure);
}
