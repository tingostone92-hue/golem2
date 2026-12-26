// Every page and settings section plugs in here.
import { installVoice } from './voice.js';
import { installComputer } from './computer.js';
import { installResearch } from './research.js';
import { installLibrary } from './library.js';
import { installRecruiting } from './recruiting.js';
import { installAccounts, loadAccounts } from './accounts.js';
import { installPlugins } from './plugins.js';
import { installSlash } from './slash.js';
import { installInbox } from './inbox.js';
import { installMail } from './mail.js';
import { installTeam } from './team.js';
import { installSchool } from './school.js';
import { installPlanner } from './planner.js';
import { installUsage } from './usage.js';
import { installKeys } from './keys.js';
import { installAutomations } from './automations.js';
import { installPhone } from './phone.js';
import { installTexts } from './texts.js';
import { installUpdates } from './updates.js';
import { installBackground } from './background.js';
import { installMind } from './mind.js';
import { installCreations } from './creations.js';
import { installClassroom } from './classroom.js';
import { installRequests } from './requests.js';
import { installGroupChat } from './groupchat.js';
import { installProductivity } from './productivity.js';
import { installCall } from './call.js';
import { installBrowserPage } from './browser-page.js';
import { installAnansiPage } from './anansi-page.js';
import './john-memory.js';
export function installFeatures(addView) {
  installVoice(); installSlash(); installLibrary(); installAccounts(); installPhone(); installTexts(); installUpdates(); installKeys();
  for (const install of [installInbox, installMail, installTeam, installSchool, installPlanner, installUsage, installResearch, installRecruiting, installComputer, installAutomations, installPlugins, installBackground, installMind, installCreations, installClassroom, installRequests, installGroupChat, installProductivity, installCall, installBrowserPage, installAnansiPage]) install(addView);
  loadAccounts();
}
