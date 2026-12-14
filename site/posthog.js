// PostHog. Until someone says yes it keeps nothing in the browser (memory only, no replay),
// so a visit is still counted but never linked to the next one. "Cookies" in the footer reopens the choice.
!function(t,e){var o,n,p,r;e.__SV||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host.replace(".i.posthog.com","-assets.i.posthog.com")+"/static/array.js",(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],Object.defineProperty(u,"toString",{configurable:!0,enumerable:!0,writable:!0,value:function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e}}),Object.defineProperty(u.people,"toString",{configurable:!0,enumerable:!0,writable:!0,value:function(){return u.toString(1)+".people (stub)"}}),o="init capture register register_once register_for_session unregister unregister_for_session getFeatureFlag getFeatureFlagResult isFeatureEnabled reloadFeatureFlags updateEarlyAccessFeatureEnrollment getEarlyAccessFeatures on onFeatureFlags onSessionId getSurveys getActiveMatchingSurveys renderSurvey canRenderSurvey getNextSurveyStep identify setPersonProperties group resetGroups setPersonPropertiesForFlags resetPersonPropertiesForFlags setGroupPropertiesForFlags resetGroupPropertiesForFlags reset get_distinct_id getGroups get_session_id get_session_replay_url alias set_config startSessionRecording stopSessionRecording sessionRecordingStarted captureException loadToolbar get_property getSessionProperty createPersonProfile opt_in_capturing opt_out_capturing has_opted_in_capturing has_opted_out_capturing clear_opt_in_out_capturing debug".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);

const consent = () => { try { return localStorage.getItem('consent') } catch { return null } }
const yes = consent() === 'yes'
posthog.init('phc_rq26aWeNeZuRwE5P2scQEMN6G4msCvVxQTmw4YNjmXP9', {
  api_host: 'https://eu.i.posthog.com',
  defaults: '2026-08-30',
  persistence: yes ? 'localStorage+cookie' : 'memory',
  disable_session_recording: !yes,
  capture_exceptions: true,
})

function choose(ok) {
  try { localStorage.setItem('consent', ok ? 'yes' : 'no') } catch {}
  posthog.set_config({ persistence: ok ? 'localStorage+cookie' : 'memory' })
  if (ok) posthog.startSessionRecording()
  else { posthog.stopSessionRecording(); posthog.reset() }
  document.querySelector('.consent')?.remove()
}

function ask() {
  if (document.querySelector('.consent')) return
  document.body.insertAdjacentHTML('beforeend', `<div class="consent" role="dialog" aria-label="Cookies">
  <p>Can I use cookies and record sessions? It shows me what people actually use on unclaimed. Say no and visits are still counted, just anonymously.</p>
  <div><button class="btn small primary" type="button" data-ok>Sure</button><button class="btn small" type="button">No thanks</button></div></div>`)
  document.querySelector('.consent').addEventListener('click', e => { const b = e.target.closest('button'); if (b) choose(b.hasAttribute('data-ok')) })
}

if (!consent()) ask()
addEventListener('click', e => { if (e.target.closest('[data-consent]')) { e.preventDefault(); ask() } })
