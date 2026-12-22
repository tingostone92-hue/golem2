// Larger parts of the window plug in here, in the order they appear in the sidebar.
import { installVoice } from './voice.js';
import { installComputer } from './computer.js';
import { installCommand } from './command.js';
import { installResearch } from './research.js';
import { installLibrary } from './library.js';
import { installRecruiting } from './recruiting.js';
import { installAccounts, loadAccounts } from './accounts.js';
import { installPlugins } from './plugins.js';
import { installSlash } from './slash.js';
import { installInbox } from './inbox.js';
import { installAutomations } from './automations.js';
import { installPhone } from './phone.js';
import { installUpdates } from './updates.js';
import { installBackground } from './background.js';
export function installFeatures(add) { installVoice(); installSlash(); installCommand(add.view); installInbox(add.view); installResearch(add.view); installRecruiting(add.view); installComputer(add.view); installAutomations(add.view); installPlugins(add.view); installBackground(add.view); installLibrary(); installAccounts(); installPhone(); installUpdates(); loadAccounts(); }
