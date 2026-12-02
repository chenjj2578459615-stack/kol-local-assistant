import test from 'node:test';
import assert from 'node:assert/strict';
import {FIELDS,normalizeYouTube,fieldText,toTSV,engagementRate,engagementAudit,resultFor} from '../extension/lib/core.js';
import '../extension/lib/page-data.js';
const yt=globalThis.KOLYouTube,id='UCBJycsmduvYEL83R_U4JriQ';
test('YouTube only accepts explicit channel references; display names and video URLs cannot select accounts',()=>{
  for(const value of ['Marques Brownlee','mkbhd','https://youtube.com.evil/@mkbhd','https://www.youtube.com/watch?v=123','https://youtu.be/123','https://www.youtube.com/results?search_query=mkbhd','http://youtube.com/@mkbhd'])assert.equal(normalizeYouTube(value),'',value);
  assert.equal(normalizeYouTube(id),`https://www.youtube.com/channel/${id}`);
  assert.equal(normalizeYouTube('https://m.youtube.com/@MKBHD/videos?x=1'),'https://www.youtube.com/@MKBHD');
  assert.equal(yt.same('@mkbhd','https://www.youtube.com/@MKBHD'),true);
  assert.equal(normalizeYouTube('https://www.youtube.com/c/Legacy'),'https://www.youtube.com/c/Legacy');
});
test('YouTube counts preserve compact precision, localized units, exact zero and unavailable values',()=>{
  for(const [text,value,approximate] of [['1.23M subscribers',1230000,true],['2140萬位訂閱者',21400000,true],['3.88K subscribers',3880,true],['1,23 M abonnés',1230000,true],['1,234 subscribers',1234,false],['No subscribers',0,false],['0 subscribers',0,false]])assert.deepEqual(yt.subscribers(text),{subscribers:value,approximate,display:text.replaceAll('萬','万')});
  assert.equal(yt.subscribers('123 videos'),null);assert.equal(yt.subscribers('Subscribe'),null);
});
test('YouTube extracts public like and comment counts from the watch page without inventing shares',()=>{
  const data={
    contents:{twoColumnWatchNextResults:{results:{results:{contents:[
      {videoPrimaryInfoRenderer:{videoActions:{menuRenderer:{topLevelButtons:[
        {segmentedLikeDislikeButtonRenderer:{likeButton:{toggleButtonRenderer:{defaultText:{accessibility:{accessibilityData:{label:'1.2K likes'}},simpleText:'1.2K'}}}}}
      ]}}}}
    ]}}}},
    engagementPanels:[{engagementPanelSectionListRenderer:{
      targetId:'engagement-panel-comments-section',
      header:{engagementPanelTitleHeaderRenderer:{contextualInfo:{runs:[{text:'345 comments'}]}}}
    }}]
  };
  assert.deepEqual(yt.videoEngagement(data),{likes:1200,comments:345});
  assert.deepEqual(yt.videoEngagement({contents:{twoColumnWatchNextResults:{results:{results:{contents:[]}},engagementPanels:[]}}}),{likes:null,comments:null});
  assert.equal(yt.metricCount('1.2 million likes'),1200000);assert.equal(yt.metricCount('0 likes'),0);
});
test('YouTube uses the current watch page’s default like count and only its comments panel',()=>{
  const button={title:'12K',accessibilityText:'like this video along with 12,318 other people'};
  const toggle={defaultButtonViewModel:{buttonViewModel:button},toggledButtonViewModel:{buttonViewModel:{title:'12319'}}};
  const likeButtonViewModel={toggleButtonViewModel:{toggleButtonViewModel:toggle}};
  const menu={topLevelButtons:[{segmentedLikeDislikeButtonViewModel:{likeButtonViewModel:{likeButtonViewModel}}}]};
  const watch={results:{results:{contents:[{videoPrimaryInfoRenderer:{videoActions:{menuRenderer:menu}}}]}}};
  const panel=(targetId,value)=>({engagementPanelSectionListRenderer:{
    targetId,header:{engagementPanelTitleHeaderRenderer:{contextualInfo:{runs:[{text:value}]}}}
  }});
  const unrelated=panel('engagement-panel-chapters','8');
  const comments=panel('engagement-panel-comments-section','418');
  const data={contents:{twoColumnWatchNextResults:watch},engagementPanels:[unrelated,comments]};
  assert.deepEqual(yt.videoEngagement(data),{likes:12318,comments:418});
  button.accessibilityText='Like this video';
  assert.deepEqual(yt.videoEngagement(data),{likes:12000,comments:418});
  button.title='Like';
  assert.deepEqual(yt.videoEngagement({...data,engagementPanels:[unrelated]}),{likes:null,comments:null});
});
test('YouTube Max engagement uses likes plus comments and ignores the unpublished share count',()=>{
  const end=Date.parse('2026-11-26T04:00:00Z'),day=86400000;
  const row={platform:'youtube',handle:'creator',capturedAt:end,exhausted:true,profile:{},overrides:{},videos:[
    {id:'first',url:'https://www.youtube.com/watch?v=first',createdAt:end-day,views:1000,likes:100,comments:50,shares:null},
    {id:'second',url:'https://www.youtube.com/watch?v=second',createdAt:end-2*day,views:100,likes:5,comments:15,shares:null}
  ]};
  assert.equal(engagementRate(row.videos[0],'youtube'),.15);assert.equal(engagementRate(row.videos[1],'youtube'),.2);
  assert.equal(engagementAudit(row,{statsDays:30}).maximum,.2);assert.equal(engagementAudit(row,{statsDays:30}).winner.id,'second');
  assert.equal(resultFor(row,{sourcePlatform:'youtube',statsDays:30},end).engagementRateMax,.2);
  assert.match(engagementAudit(row,{statsDays:30}).formula,/点赞数＋评论数）÷/);
  assert.equal(engagementAudit({...row,videos:[{...row.videos[0],comments:null}]},{statsDays:30}).maximum,null);
});
test('Only the current channel header supplies counts; recommended creators and names cannot fill missing data',()=>{
  const data={metadata:{channelMetadataRenderer:{externalId:id,title:'Name'}},header:{pageHeaderRenderer:{content:{pageHeaderViewModel:{metadata:{metadataRows:[{metadataParts:[{text:{content:'3.88K subscribers'}},{text:{content:'500 videos'}}]}]}}}}},contents:{subscriberCountText:{simpleText:'999M subscribers'}}};
  assert.equal(yt.extract(data).subscribers,3880);assert.equal(yt.extract({...data,header:{}}).subscribers,undefined);
  assert.equal(globalThis.KOLPageData.profile({uniqueId:'a',youtube_channel_title:'Name'},{}).youtube,'');
  assert.equal(globalThis.KOLPageData.profile({uniqueId:'a',youtube_channel_id:id},{}).youtube,normalizeYouTube(id));
});
test('YouTube export follows Instagram, uses existing display units, and preserves absent values',()=>{
  const index=FIELDS.findIndex(f=>f.key==='youtubeSubscribers');assert.ok(index>FIELDS.findIndex(f=>f.key==='instagramFollowers'));assert.equal(FIELDS[index-1].key,'youtubeUrl');
  assert.equal(fieldText('youtubeSubscribers',7700000),'7.7M');assert.equal(fieldText('youtubeSubscribers',3880),'3.88k');assert.equal(fieldText('youtubeSubscribers',null),'');
  assert.equal(toTSV([{youtubeSubscribers:3880}],[FIELDS[index]],false),'3.88k');
});
