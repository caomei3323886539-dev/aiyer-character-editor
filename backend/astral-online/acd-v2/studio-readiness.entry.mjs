// Package with a generated studio-readiness.config.mjs containing only the
// isolated project's public browser key. There are no private credentials.
import publicKey from './studio-readiness.config.mjs';
import {makeReadinessHandler} from './studio-readiness.mjs';
Deno.serve(makeReadinessHandler({projectUrl:Deno.env.get('SUPABASE_URL'),publicKey}));
