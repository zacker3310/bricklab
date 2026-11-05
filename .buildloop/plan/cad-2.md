# PLAN cad-2

CREATE dist/src/params.js: parseExpression, evaluate, dependencies, resolve, patternCopies.
MODIFY dist/src/model.js: parameters and features in snapshot, plan, serialize, validateProject; setParameters, addPattern, editPattern, dissolvePattern.
MODIFY dist/src/check.js: broken pattern finding. MODIFY dist/src/commands.js: checkbox fields.
MODIFY dist/src/hud.js, main.js: Design panel, linked option on Array. MODIFY dist/sw.js, package.json: new file, 0.11.0.
CREATE tests/params.test.js. Verify: `npm test`, scripted Chromium.
