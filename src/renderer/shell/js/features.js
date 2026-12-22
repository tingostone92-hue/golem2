// Larger parts of the window plug in here.
import { installVoice } from './voice.js';
import { installComputer } from './computer.js';
import { installCommand } from './command.js';
import { installResearch } from './research.js';
import { installLibrary } from './library.js';
export function installFeatures(add) { installVoice(); installCommand(add.view); installResearch(add.view); installComputer(add.view); installLibrary(); }
