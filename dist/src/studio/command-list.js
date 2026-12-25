// The command palette's list: every command with its label, its shortcut and extra words to find it by.
import { shortcut } from '../commands.js';

// The list is computed, and a studio module only declares, so the entry builds it by calling defineCommands(). It has
// no value until then. One command is there only while there is something for it to download, and one is named
// after what it would do now, so the list is built again when the studio keeps a text it could not open and whenever the
// palette opens.
import { keptText } from './persist.js';
import { state } from './stage.js';

export let COMMANDS;
export function defineCommands() {
  COMMANDS = [
    ['tool:build', 'Build tool', 'B'],
    ['tool:select', 'Select tool', 'V'],
    ['tool:transform', 'Move tool', 'W'],
    ['tool:measure', 'Measure two pieces', 'M'],
    ['xf:all', 'Select all', shortcut('A'), 'everything'],
    ['xf:invert', 'Invert selection', shortcut('I')],
    ['xf:clear', 'Clear selection', 'Esc', 'deselect none'],
    ['xf:connected', 'Select linked pieces', '', 'connected assembly'],
    ['xf:samepart', 'Select same part'],
    ['xf:samecolor', 'Select same colour', '', 'color'],
    ['xf:rotate', 'Turn selection a quarter', 'R', 'rotate'],
    ['xf:mirror:x', 'Mirror selection in X', '', 'flip'],
    ['xf:mirror:z', 'Mirror selection in Z', '', 'flip'],
    ['xf:mirrorcopy:x', 'Mirror copy in X', '', 'twin symmetric'],
    ['xf:mirrorcopy:z', 'Mirror copy in Z', '', 'twin symmetric'],
    ['xf:dup', 'Copy selection', shortcut('D'), 'duplicate'],
    ['xf:array', 'Array selection…', '', 'pattern repeat linear'],
    ['xf:position', 'Set position…', '', 'move type exact coordinates x y z'],
    ['xf:group', 'Group selection', shortcut('G'), 'assembly'],
    ['xf:ungroup', 'Ungroup', shortcut('G', { shift: true }), 'assembly'],
    ['xf:lock', 'Lock selection', '', 'protect finished'],
    ['xf:unlock', 'Unlock selection', '', 'locked free'],
    ['xf:delete', 'Delete selection', 'Del', 'remove'],
    ['xf:hide', 'Hide selection'],
    ['xf:isolate', 'Isolate selection', '', 'hide others'],
    ['xf:showall', 'Show all pieces', '', 'unhide'],
    ['xf:focus', 'Frame selection', '', 'zoom fit'],
    ['edit:tree', 'Pieces and groups', 'G', 'outline tree hierarchy'],
    ['edit:lasso', 'Select by drawing a loop', 'J', 'lasso'],
    ['edit:pivot', 'Set or clear the pivot', 'N', 'turn centre'],
    ['edit:pivot:at', 'Type the pivot…', '', 'turn centre x z'],
    ['pieces', 'Search pieces…', '/', 'find catalog brick'],
    ['catalog:recent', 'Recent pieces', '', 'last used placed'],
    ['catalog:starred', 'Starred pieces', '', 'favourites'],
    ['star', `${state.starred.includes(state.part) ? 'Unstar' : 'Star'} this piece`, '', 'favourite'],
    ['aim:next', 'Next spot for the piece in hand', 'Tab', 'cycle alternative'],
    ['design', 'Parameters and patterns', '', 'design parametric linked feature history timeline'],
    ['check', 'Check the build', '', 'validate diagnostics floating weak'],
    ['parts', 'Parts list', '', 'bom bill of materials count'],
    ['parts:csv', 'Download parts list as CSV', '', 'bom export'],
    ['steps:open', 'Step through instructions', '', 'build order assembly playback'],
    ['undo', 'Undo', shortcut('Z')],
    ['redo', 'Redo', shortcut('Z', { shift: true })],
    ['home', 'Reset view', 'F'],
    ['topview', 'Top view', 'T'],
    ['view:front', 'Front view'],
    ['view:back', 'Back view'],
    ['view:left', 'Left view'],
    ['view:right', 'Right view'],
    ['view', 'View panel', '', 'camera look'],
    ['xray', 'Toggle X-ray', 'X', 'see through'],
    ['light', 'Lighting', '', 'lights sun daylight evening'],
    ['turntable', 'Turntable', '', 'spin present'],
    ['grid', 'Toggle grid'],
    ['plate', 'Build plate…', '', 'baseplate size table ground studs large none'],
    ['projects', 'My builds', '', 'open starter'],
    ['lib:new', 'New build', '', 'empty plate'],
    ['lib:rename', 'Rename build', '', 'name title'],
    ['lib:duplicate', 'Duplicate build'],
    ['lib:keep', 'Save a version', '', 'snapshot history backup'],
    ['lib:versions', 'Versions', '', 'history restore earlier'],
    ['lib:share', 'Share a link to this build', '', 'copy send url'],
    ['lib:delete', 'Delete build', '', 'bin'],
    ['lib:trash', 'Open the trash', '', 'restore bin'],
    ['import', 'Open a file…', '', 'import ldraw ldr mpd project'],
    ['download', 'Download project', shortcut('S'), 'save export'],
    ['ldraw:export', 'Export as LDraw', '', 'ldr download'],
    ['gltf:export', 'Export as a 3D model', '', 'gltf glb download'],
    ['photo', 'Save a snapshot', '', 'image png'],
    ...(keptText() === null
      ? []
      : [['kept:download', 'Download the build that could not be opened', '', 'recover damaged text']]),
    ['settings', 'Workshop settings', '', 'gravity sound'],
    ['help', 'Help', 'H'],
  ].map(([id, label, keys = '', search = '']) => ({ id, label, keys, search }));
}
