# cad-23: claims

- Every control is on screen and at least 44 px, on ten phone sizes and four tablet sizes. Tests "target sizes and fit" in
  `e2e/phone.spec.js`.
- No message, chip or bubble lies over a control where there is room, and a message is never dropped. Tests "messages", "a message
  with a long name of many words / of one word ...", "the Stop chip lies over no control on any screen".
- The wheel, its ring and the bubble keep to the safe areas. Tests "safe areas".
- Show all is there whenever a piece of this build is hidden, and only shows the pieces: it keeps an aimed ghost, a copy in hand, a
  held action and the step of Steps. Tests "Show all ..." in `e2e/phone.spec.js` and `e2e/visual.spec.js`.
- Tab marks every control of the catalog, the menu and the wheel. Tests "Tab marks ...".
- On touch, Move and Copy say "Tap where ...". Test "Cancel puts a piece picked up with Move back, and lets go of a copy".
- Set position moves the selection in one step of Undo and refuses in the form. Test "Set position, from the commands, ...".
- The tip stays away on later visits, and nothing about it is saved before. Tests "... puts the tip away for the next visits too"
  and the settings tests of `e2e/commands-settings.spec.js`, which are as they were.
