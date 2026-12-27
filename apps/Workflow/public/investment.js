// Independent capital scenario. No annualization of a single disruption.
function invRound(n,d) {
  return n<0n ? -invRound(-n,d) : (n+d/2n)/d;
}

export function investmentCases({upfront,benefit,operating,years,rateBps}) {
  if(![upfront,benefit,operating].every(x=>Number.isSafeInteger(x) && x>=0 && x<=1e12) ||
     !Number.isInteger(years) || years<1 || years>30 ||
     !Number.isInteger(rateBps) || rateBps<0 || rateBps>10000)
    throw Error('Check amounts, term and rate.');
  const scale=10000n, divisor=scale+BigInt(rateBps);
  return [80,100,120].map(percent=>{
    const gross=invRound(BigInt(benefit)*BigInt(percent),100n);
    const net=gross-BigInt(operating);
    let value=-BigInt(upfront), paybackYear=upfront===0?0:null;
    for(let year=1;year<=years;year++) {
      const t=BigInt(year);
      value+=invRound(net*scale**t,divisor**t);
      if(paybackYear===null && net*t>=BigInt(upfront)) paybackYear=year;
    }
    return {percent,annualNet:Number(net),npv:Number(value),paybackYear};
  });
}

export function investmentPanel(parent) {
  function add(root,tag,text='',cls='') {
    const el=document.createElement(tag);
    el.className=cls;
    el.textContent=text;
    root.append(el);
    return el;
  }
  const panel=add(parent,'details');
  add(panel,'summary','Long-term investment · sensitivity');
  add(panel,'p','Test a separate capital proposal such as a backup press. Enter incremental cash flows from your own annual estimates. These inputs never affect the recovery ranking.');
  const fields=add(panel,'div','','fc-fields');
  const inputs=[];
  for(const [name,max] of [['Upfront cost · USD',1e10],['Annual gross benefit · USD',1e10],
    ['Annual operating cost · USD',1e10],['Years',30],['Annual discount · %',100]]) {
    const input=add(add(fields,'label',name),'input');
    input.type='number';
    input.min=name==='Years'?'1':'0';
    input.max=String(max);
    input.step=name==='Years'?'1':'0.01';
    inputs.push(input);
  }
  const evidence=['I checked the costs against quotes','I checked the benefits against historical records'].map(name=>{
    const input=add(add(panel,'label',name),'input');
    input.type='checkbox';
    return input;
  });
  const output=add(panel,'div');
  output.setAttribute('aria-live','polite');
  const usd=cents=>(cents/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
  function update() {
    output.replaceChildren();
    if(inputs.some(x=>!x.value || !x.validity.valid || !/^\d+(\.\d{1,2})?$/.test(x.value))) {
      add(output,'p','Enter all five values. Use up to two decimals, 1–30 whole years and a rate of 0–100%.');
      return;
    }
    const [upfront,benefit,operating,years,rateBps]=inputs.map((input,i)=>{
      const [whole,fraction='']=input.value.split('.');
      return i===3?Number(whole):Number(whole)*100+Number(fraction.padEnd(2,'0'));
    });
    add(output,'p',evidence.every(x=>x.checked)?'Evidence checks marked by user. Estimates remain unverified.':'Assumptions only · evidence checks incomplete.');
    const grid=add(output,'div','','op-grid');
    for(const row of investmentCases({upfront,benefit,operating,years,rateBps})) {
      const item=add(grid,'article');
      add(item,'b',row.percent+'% of gross benefit');
      add(item,'p','Annual net '+usd(row.annualNet));
      add(item,'p','Net present value '+usd(row.npv));
      add(item,'p',row.paybackYear===null?'No payback within term':'Simple payback · year '+row.paybackYear);
    }
    add(output,'small','Upfront cost today. Flat annual flows paid at year end. Discounted flows rounded to cents each year. Simple payback excludes discounting. Taxes, financing and resale are excluded.');
  }
  for(const input of inputs) input.oninput=()=>{
    for(const check of evidence) check.checked=false;
    update();
  };
  for(const check of evidence) check.onchange=update;
  update();
  return panel;
}
