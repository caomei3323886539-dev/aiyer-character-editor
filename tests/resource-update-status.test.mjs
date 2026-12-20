import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const updateJs = readFileSync(new URL('../android-update.js', import.meta.url), 'utf8');
const discovery = readFileSync(new URL('../android/app/src/main/java/com/aiyer/astralarchive/ResourceDiscovery.kt', import.meta.url), 'utf8');
const resourceUpdate = readFileSync(new URL('../android/app/src/main/java/com/aiyer/astralarchive/ResourceUpdate.kt', import.meta.url), 'utf8');

test('missing resource manifests are not reported as already current', () => {
  assert.match(resourceUpdate, /send\("resourceCurrent","noManifest" to true\)/);
  assert.match(resourceUpdate, /if\(!integrity\.isNew\(v\)\)\{if\(!passive\)send\("resourceCurrent"\)\}/);
  assert.match(updateJs, /x\.state==='resourceCurrent'&&x\.noManifest\)label='暂无可用资源清单'/);
  assert.match(updateJs, /show\(x\.noManifest\?'暂无可用资源清单':'资源已是最新版本'/);
  assert.match(discovery, /responseCode==404\)\{last=IllegalStateException\("暂无可用资源清单"\)/);
  assert.doesNotMatch(updateJs, /case 'resourceCurrent':if\(resourceAuto\)\{resourceAuto=false;close\(\);break\}show\('资源已是最新版本'\)/);
});
