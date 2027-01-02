UI components in src/components/ui are adapted from Prestige UI
(https://github.com/vora-aryan/prestige-ui), used under this licence:

MIT License

Copyright (c) 2026 Prestige UI

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

---

Speech to text in Ask Sarthi is TinyASR by Telegram Messenger
(https://github.com/dkaraush/tinyasr), used under the Apache License 2.0.
`scripts/get-speech-files.mjs` downloads its WebAssembly files, its English model
and the full licence text, which this site serves as `LICENSE.txt` beside them.
`speech-worker.ts` and `speech-mic.js` in src/features/assistant are adapted from
its `web/index.html`.

It finds speech with Silero VAD (https://github.com/snakers4/silero-vad), used
under the MIT License, Copyright (c) 2020-present Silero Team.
