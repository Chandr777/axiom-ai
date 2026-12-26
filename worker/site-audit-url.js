export {checkPublicUrl,pageProfile} from './express-intake.js';
import {publicWebsite} from '../src/expressLogic.js';
export function publicWebsiteForAudit(value){const website=publicWebsite(value);if(new URL(website).protocol!=='https:')throw Error('unsafe_website');return website;}
