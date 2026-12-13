export const tiers=['Common','Uncommon','Rare','Epic','Legendary','Mythic'];
export const types=['Species','Classes','Items','Companions','Achievements','Titles','Frames','Backgrounds','Seasonal','Announcements','Floors','Bosses','Events'];
const lines=s=>s.trim().split('\n').map(s=>s.split('|'));
const species=lines(`
Human|Pocket Inventory|Arrived with a backpack containing three pencils and a smaller backpack.
Robot|Pending Restart|Built on a Friday. Its warranty expired on Thursday.
Slime|Flexible Scheduling|Fits into every organizational chart, including the footer.
Goosefolk|Unreasonable Confidence|Marched into orientation carrying a clipboard. Everyone assumed it was in charge.
Catfolk|Gravity Inspection|Tests whether office supplies still fall off desks. Results remain consistent.
Skeleton|Internal Structure|An unfortunate filing error classified this employee as a diagram.
Goblin|Cable Collection|Runs the gift shop out of a drawer labeled Spare Parts.
Raccoonfolk|After-Hours Audit|Can appraise an unattended snack from two corridors away.
Alien|Local Customs|Practiced a friendly Earth greeting. Accidentally ordered a forklift.
Sentient Potato|Starch Forecast|Sprouted in the suggestion box. Management took the hint.
Capybara|Emergency Calm|Watched the lift catch fire and quietly rescheduled the lift.
Duckfolk|Waterproof Minutes|Records meeting notes in a pond. Requests waterproof ink.
Mushroomfolk|Network Courtesy|Connected to the underground network before anyone installed the routers.
Lizardfolk|Solar Recharge|Booked the only sunny desk nine quarters in advance.
Frogfolk|Leap of Logic|Crosses the entire flowchart in a single speculative hop.
Rock Golem|Rock-Solid Alibi|Worked in foundations before the building arrived.
Land Shark|Carpet Navigation|Tracks lost staplers by vibrations through low-pile carpet.
Tiny Dinosaur|Historic Precedent|Has seniority over the HR department and most continents.
Penguinfolk|Formal Arrival|Arrived overdressed for casual Friday. Received a promotion.
Ghost|Transparent Policy|Still waiting for its attendance badge to detect a presence.
Octopusfolk|Parallel Processing|Has a different pen for each of eight simultaneous meetings.
Snailfolk|Priority Shipping|The destination usually develops around it.
Sentient Cardboard Box|Return to Sender|Delivered itself to orientation and signed for the package.
Living Toast|Crunch Time|Started as a breakfast option and negotiated a desk.
Animated Sock|Pair Programming|Seeks the colleague it last saw in the laundry portal.
Crabfolk|Lateral Thinking|Insists that sideways is a valid career direction.
Miniature Dragon|Thermal Receipt|Prints receipts by breathing politely on special paper.
Cosmic Blob|Orbital Drift|Took a wrong turn at a nebula and found the staff entrance.
Enchanted Teddy Bear|Soft Launch|Appointed director of padded landing surfaces.
Sentient Trash Can|Restore Deleted Item|Has strong opinions about what belongs in the archive.
`);
const jobs=lines(`
Monster Truck Driver|Unnecessary Horsepower|The freight lift has a strict one-truck capacity. You checked twice.|Ramp Inspector
Wi-Fi Wizard|Signal Séance|Summons one more bar by facing the correct ceiling tile.|Keeper of the Bars
Combat Accountant|Aggressive Mathematics|Balances any budget using a pencil with excellent posture.|Margin Marshal
Lunchroom Paladin|Tray Defense|Swore a solemn oath to return the good spoons.|Tray Guardian
Certified Button Masher|Express Input|Passed the practical exam before the light came on.|Button Laureate
Duct Tape Engineer|Temporary Forever|Every repair is temporary until the paperwork goes missing.|Adhesion Fellow
Professional Side Quester|Scenic Route|Found three other jobs on the way to this one.|Detour Director
Keyboard Gladiator|Caps Lock Ceremony|Carries a ceremonial space bar in a velvet sleeve.|Key Captain
Unlicensed Potato Wizard|Starch Magic|The licensing board has asked to see the potato again.|Tater Adjunct
Dungeon Delivery Driver|Doorstep Warp|Delivers to Floor Zero, which denies having a front door.|Parcel Pilot
Professional Button Installer|Switch Placement|Installed a button that requests another button.|Panel Planner
Hallway Ranger|Corridor Compass|Can identify a hallway by its fluorescent hum.|Hall Marshal
Algorithm Alchemist|Recipe Rewrite|Turns one very long instruction into three much better ones.|Recipe Fellow
Tactical Librarian|Silent Retrieval|Can find any book by its particular brand of silence.|Stack Captain
Intergalactic Janitor|Orbital Sweep|The dustpan is rated for small moons.|Orbit Custodian
Debugging Detective|Breadcrumb Vision|Interviews variables separately to compare their stories.|Trace Inspector
Professional Overthinker|Second Second Opinion|Reserved two backup plans in case the backup plan cancels.|Contingency Chief
Snack Logistics Coordinator|Cracker Routing|Maintains the galaxy’s only snack timetable accurate to the crumb.|Crumb Dispatcher
Rubber Duck Therapist|Reflective Quack|Specializes in letting the programmer finish the sentence.|Quack Consultant
Department of Redundancy Employee|Double Duplicate|Was hired twice for the same opening.|Deputy Deputy
Spreadsheet Sorcerer|Cell Summoning|Has a cell for everything, including the spreadsheet.|Grid Keeper
Certified Speed Walker|Urgent Stroll|Both feet have signed the corridor speed agreement.|Pace Official
Portal Maintenance Technician|Reboot Doorway|The warranty covers the left side of the portal.|Hinge Expert
Breakfast Barbarian|Waffle Override|Filed a proposal to extend breakfast to all nine floors.|Griddle Chief
Professional Floor Inspector|Advanced Standing|Spent years studying what everything else stands on.|Surface Scholar
Unauthorized Inventor|Prototype Surprise|Built a machine that issues its own permission slips.|Patent Pending
Supreme Loading Screen Administrator|Progress Estimate|Moved the bar to 99 percent for dramatic effect.|Spinner Regent
Interdimensional Customer Support|Universal Hold Music|Your universe is very important to this department.|Hold Maestro
Assistant to the Dungeon Manager|Borrowed Authority|Holds the spare key to the spare key drawer.|Deputy Adjacent
Supreme Commander of Absolutely Nothing|Ceremonial Gesture|Has a sash and complete jurisdiction over the sash.|Sash Commander
`);
const companions=lines(`
Sir Sleeps-a-Lot|The incident has been postponed until after my nap.
His Royal Starchness|You may address the crown directly.
Mellow Byte|I have rescheduled the emergency for a calmer time.
Professor Puddle|I heard the bug. Please continue.
Axle Junior|The desk ramp is within acceptable limits.
Toastmaster 8|My schedule is lightly browned.
Briefcase Goose|The briefcase contains a smaller, more important briefcase.
Patch 0.9|Checking for updates since last Tuesday.
Gloopy Shades|My sunglasses are load-bearing.
Ledger Bandit|Every snack has been accounted for.
Hoverboard Keyboard|Space bar requesting additional airspace.
Nugget Prime|My breading has diplomatic immunity.
Diva Fin|The lighting in this bowl is almost acceptable.
Doorothy|I open directly into the concept of a hallway.
Boxwell|I am thinking outside myself.
Cone Snail|I brought my own traffic control.
Lux the Moth|Is that lamp accepting applications?
Jam Session|I printed the apology on both sides.
Postmaster Newt|One letter for the occupant of this dimension.
Snapper|Your papers are safe in my extremely small hands.
`);
export const floors=lines(`
The Tutorial Nobody Asked For|Orientation intake|The Welcome Wheel|Trace three instructions in order.|Explain one step to a partner.
The Identity Crisis|Identity services|The Duplicate Badge|Identify the input and output of a program.|Design a fictional badge.
The Department of Questionable Employment|Licensing office|The Conditional Committee|Test both branches of a decision.|Find a third test case.
The Room of Mild Inconveniences|Maintenance bay|The Buffering Beast|Use a trace table to locate a bug.|Explain the fix to a rubber duck.
The Loot Distribution Error|Dispatch warehouse|The Off-by-One Clerk|Check the boundaries of a loop.|Predict the last iteration.
The Unnecessary Complication|Machine works|The Infinite Loop|Refactor repeated instructions into a function.|Give the function a clearer name.
The Corporate Evaluation|Audit chamber|The Bug King|Compare expected and observed outputs.|Write a new test case.
The Suspiciously Difficult Floor|Stack archive|The Missing Semicolon|Review a project against its criteria.|Offer a partner one specific observation.
The Final Educational Incident|Compiler core|The Final Compiler|Demonstrate a finished project and explain a design choice.|Write a note for the next crawler.
`);
const gear=lines(`
Rubber Duck|Tools|Listens at an industry-leading volume.
Chromebook|Tools|Displays a progress bar for the progress bar.
Duct Tape|Tools|Approved for repairs to imaginary machinery.
Chicken Nugget|Artifacts|Comes with a velvet presentation napkin.
Odd Sock|Accessories|Its partner requested a transfer.
Silver Spoon|Tools|Hums gently in the presence of pudding.
Hard Hat|Headwear|Protects against falling paperwork.
Lost Pencil|Tools|Always appears just after you borrow one.
Calculator|Tools|Shows its work in interpretive dance.
Keyboard|Tools|The space bar has requested more space.
USB Cable|Accessories|Points the correct way every third time.
Semicolon|Artifacts|Has an alibi for the missing punctuation.
Backpack|Accessories|One pocket is legally a closet.
Redundancy Badge|Accessories|Certifies that the badge is certified.
Empty Mug|Artifacts|Contains the aroma of a coffee break.
Certificate|Artifacts|Printed on officially unofficial paper.
Traffic Cone|Headwear|Directs tiny forklift traffic.
Safety Visor|Headwear|The reflection has its own employee number.
Binder Clip|Accessories|Can hold a very small meeting together.
Pocket Antenna|Headwear|Tunes in to tomorrow’s lunch menu.
`);
const suffix=['of Questionable Origin','of Infinite Patience','of Unnecessary Power','of Mild Inconvenience','of Executive Privilege'];
const milestones=lines(`
Participation|Roll Call Legend|Checked In|Present Tense|Signal Received|Department Regular|Join a teacher-led activity.
Improvement|Second Draft|New Personal Best|Unexpected Plot Twist|Revision Division|Version Two|Show improvement on work reviewed by the teacher.
Completion|Signed and Filed|Project Pilot|Submission Accepted|Return Receipt|The Last Checkbox|Submit the assigned work for teacher verification.
Problem-solving|The Duck Agrees|Bug Detective|Trace Evidence|Case Closed|One Less Mystery|Explain a verified debugging strategy.
Typing|Home Row Hero|Space Cadet|Shift Supervisor|Key Witness|Return Specialist|Complete the teacher-verified typing target.
Classroom habits|Manual Reader|Ready at the Bell|Tab Tamer|Tool Keeper|Clean Handoff|Demonstrate a positive classroom routine.
Level|Freight Passenger|Lift Operator|Badge Upgrade|Upper Management|Penthouse Potato|Reach the displayed crawler level.
Collection|Pocket Museum|Shelf Expansion|Archive Clerk|Curator on Duty|Museum Director|Discover the displayed number of collectibles.
Season|Orientation Survivor|Floor Reporter|Campaign Clerk|Quarter Master|Credits Roller|Complete the teacher-confirmed floor or season objective.
Collaboration|Pair Pilot|Helpful Echo|Shared Keyboard|Duck Council|Team Receipt|Support a partner during a teacher-verified activity.
`);
let all=[];
function entry(type,i,name,desc,extra={}){return {id:type.toLowerCase()+'-'+i,type,i,name,desc,rarity:tiers[i%6],unlock:'Teacher award or collection exchange',...extra}}
species.forEach(([name,ability,desc],i)=>all.push(entry('Species',i,name,desc,{ability,unlock:'Species selection milestone',art:'race-'+i})));
jobs.forEach(([name,ability,desc,title],i)=>all.push(entry('Classes',i,name,desc,{ability,title,unlock:'Class selection milestone',art:'stamp-'+i,announcement:'Licensing has issued the '+name+' badge. '+desc})));
gear.forEach(([base,slot,desc],k)=>suffix.forEach((s,j)=>{const i=k*5+j;all.push(entry('Items',i,base+' '+s,desc,{slot,ability:['Projects an amber inventory stamp.','Emits one ceremonial sparkle.','Leaves a violet trail on its display card.','Blinks in approved office rhythm.','Displays a miniature service ribbon.'][j],art:'tool-'+k}))}));
companions.forEach(([name,desc],i)=>all.push(entry('Companions',i,name,desc,{slot:'Companions',art:'pal-'+i})));
milestones.forEach(([group,...parts],j)=>parts.slice(0,5).forEach((name,k)=>all.push(entry('Achievements',j*5+k,name,'PIP/9 has requisitioned a commemorative stamp for '+name+'.',{group,unlock:j===6?'Reach level '+[2,5,10,15,20][k]:j===7?'Collect '+[5,12,25,50,100][k]+' cards':parts[5]+' Teacher confirmation required.',art:'stamp-'+(j*5+k)}))));
jobs.forEach(([,,,title],i)=>all.push(entry('Titles',i,title,'A legally impressive line underneath your name.',{slot:'Titles',unlock:'Choose '+jobs[i][0]+'.'})));
['Freight','Circuit','Portal','Survey','Executive'].forEach((n,i)=>['Brass','Cobalt','Violet'].forEach((v,j)=>all.push(entry('Frames',i*3+j,v+' '+n+' Frame','A stamped bezel from the '+n.toLowerCase()+' division.',{slot:'Frames'}))));
['Loading Dock','Violet Intake','Night Shift','Signal Green','Brass Works','Blue Archive'].forEach((n,i)=>all.push(entry('Backgrounds',i,n,'A backdrop issued by Understudy Orbital.',{slot:'Backgrounds'})));
['Opening Shift Patch','Midseason Transit Pass','End Credits Pin'].forEach((n,i)=>all.push(entry('Seasonal',i,n,'Souvenir of the Educational Incident.',{slot:'Artifacts',unlock:'Teacher season award'})));
export const catalog=all;
export const thresholds=[0,45,90,135,180,225,275,325,375,425,475,525,590,655,720,785,850,930,1010,1090];
export function level(xp,curve=thresholds){return Math.max(1,curve.filter(n=>xp>=n).length)}
export const notices=Object.fromEntries(Object.entries({
 xp:'Credit posted|The meter moved|The ledger blinked|Your receipt is ready',
 level:'Lift clearance granted|A new level is yours|The badge printer stirred|Promotion recorded',
 loot:'Container unsealed|Parcel delivered|The hinges have spoken|Inventory expanded',
 character:'Badge photo filed|Identity recorded|Wardrobe notified|Licensing completed',
 achievement:'Citation issued|Plaque ordered|Achievement registered|Recognition approved',
 floor:'Lift doors opening|New floor released|Transit approved|Platform aligned',
 objective:'Evidence reviewed|Objective verified|The stamp landed|Work acknowledged',
 event:'Broadcast live|Activity scheduled|Crew summoned|Event signal received',
 season:'Quarter filed|Season updated|Calendar adjusted|Archives notified',
 equip:'Loadout registered|Display updated|Wardrobe signed off|Fitting completed'
}).map(([k,v])=>[k,v.split('|').flatMap(lead=>['The receipt has a receipt.','Accounting is taking a moment.','Please applaud at a regulation volume.','The office fern voted in favor.','Someone finally labeled the lever.','Our spare clipboard is thrilled.','This concludes the dramatic portion.','The stamp pad has been promoted.'].map(t=>lead+'. '+t))]));
