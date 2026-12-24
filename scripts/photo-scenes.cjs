'use strict';
// Supplemental documentary subjects. Search for a specific object or activity,
// never the word "AI", a company alone, a logo or a generic office.
const scenes=[
  [/ウェハー?|ウエハー?|半導体製造|半導体工場/, 'silicon wafer', /silicon wafer/i, '半導体ウエハー'],
  [/GPU|AI半導体|AIチップ|演算基盤/, 'NVIDIA GPU board', /(?:gpu|graphics card|dgx|tesla [avh]\d0)/i, '画像処理用の計算機器'],
  [/データセンター|サーバーラック/, 'data center server racks', /server racks?|data cent(?:er|re)/i, 'データセンターの設備'],
  [/人型ロボット|ヒューマノイド/, 'humanoid robot', /humanoid robot/i, '人型ロボット'],
  [/ロボットアーム|産業用ロボット/, 'robotic arm', /robot(ic)? arm|industrial robot/i, '産業用ロボット'],
  [/自動運転|ロボタクシー/, 'self driving car', /self driving car|autonomous vehicle|robotaxi/i, '自動運転車'],
  [/ドローン|無人航空機/, 'quadcopter drone', /quadcopter|camera drone/i, 'ドローン'],
  [/スマートグラス|AIグラス|ARグラス/, 'smart glasses', /smart ?glasses|ar glasses/i, 'スマートグラス'],
  [/VRヘッド|XRヘッド|仮想現実/, 'virtual reality headset', /(?:vr|virtual reality) headset/i, 'VRヘッドセット'],
  [/動画編集|映像編集|動画生成|映像制作|動画制作/, 'video editing suite', /video editing|film editing/i, '映像編集の作業環境'],
  [/音声合成|音楽生成|音楽制作|音声生成|録音スタジオ/, 'recording studio microphone', /(?:recording|studio|condenser) microphone/i, '録音用マイク'],
  [/会議|議事録/, 'video conferencing meeting', /video ?conferenc/i, 'ビデオ会議'],
  [/学習講座|オンライン講座|オンライン授業/, 'online class', /online class|distance learning/i, 'オンライン学習'],
  [/デザイン制作|グラフィックデザイン|画像編集/, 'graphic designer at work', /graphic design(?:er| studio)|photo editing/i, 'デザイン制作の作業例'],
  [/コーディング|プログラミング|コード生成|コードレビュー|ソフトウェア開発/, 'computer programmers working', /programmers? (?:at work|working|coding)|pair programming/i, 'プログラミング作業'],
  [/裁判|訴訟|和解案/, 'judicial gavel', /\bgavel\b/i, '裁判用の木づち'],
  [/半導体設計|CPU設計|RISC-V/, 'RISC-V chip', /risc v.*(?:cpu|chip|processor)/i, 'RISC-Vのチップ'],
  [/医療画像|画像診断|CT検査/, 'CT scanner', /ct scanner/i, 'CT検査装置'],
  [/同時通訳|自動通訳/, 'simultaneous interpretation booth', /interpret(?:ation|er).*booth/i, '同時通訳ブース'],
  [/ネットワーク機器|ネットワーク監視|通信インフラ/, 'network switch ethernet cables', /network switch|ethernet switch/i, '通信機器の接続例']
];
function sceneFor(item){
  const row=scenes.find(([re])=>re.test([item.title,item.story_subject].join(' ')));
  if(!row)return;
  const [,query,pattern,label]=row;
  return {query,label,matches(title){
    const name=title.replace(/^File:/i,'').replace(/[_-]/g,' ');
    return /\.jpe?g$/i.test(name)&&pattern.test(name)&&
      !/logo|mockup|poster|diagram|render|screenshot|icon|symbol|cartoon|illustration|generated|drawing|montage|collage|vector|infographic|protest|portrait|stock photo|wallpaper|painting|meme|banner|figure \d|parody/i.test(name);
  }};
}
module.exports={sceneFor};
