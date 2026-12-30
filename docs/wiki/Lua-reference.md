**Everything a script can write.** The same list is in the editor beside each script, under **What I can write**, where a click puts it into the text.

<!-- REFERENCE -->

## How to read it

- `self:jump(power)`: a function, with what it takes in brackets. What is in square brackets, such as `[how]`, can be left out.
- `self.position`: a value. **Can be changed** means that you can also write `self.position = …`.
- **waits until it is done**: the script goes on with the next line only then. Everything else in the game goes on meanwhile.
- **place or direction**: a `vec`, such as `vec(0, 100, 0)` or `self.up * 100`. **place or object**: a `vec`, or an object itself, whose place is taken.
- **or nil**: there may be nothing. Check with `if x then` before you use it.

## Units

| What | Unit |
| --- | --- |
| Places and distances | Units of the game. Mario is about 150 high. |
| Angles | Degrees. |
| Times in `wait`, `moveTo` and the like | Seconds. |
| Speeds in `followPath`, `moveTowards`, `velocity` | Units per frame. 10 is 600 units a second: there are 60 frames. |
| Power in `jump` | Units per frame at the start. 30 throws Mario about as high as a jump. |
| Volume | From 0 to 1. |
| Frames of an animation | Counted from 0. |

## Differences from Lua on a computer

It is Lua 5.3 without what a game has no use for: there are no files (`io`), no `load`, no `os.exit`. Everything else is there, including closures, metatables and coroutines. Whole numbers and numbers with decimals are kept apart as in Lua 5.3: `7 // 2` is 3, `7 / 2` is 3.5.
