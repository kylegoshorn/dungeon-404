import {seed} from '../public/engine.js';
// Emits a standalone SQL seed. It does not contact a database or create accounts.
console.log("insert into public.d404_workspaces(document) values ($d404$"+JSON.stringify(seed())+"$d404$::jsonb) returning id;");
