# Licence texts of the libraries compiled into the OCR engine

The engine is tesseract.js-core 7.0.0 (tag v7.0.0, commit acffef2b66eb44a31df297e11d905f4b39001068 of github.com/naptha/tesseract.js-core). The libraries and their commits are those its build files name: `.gitmodules` and the submodule commits, `build.sh`, `build-scripts/`, `build-with-docker.sh` (Emscripten 4.0.15) and the link list in the Tesseract fork's `CMakeLists.txt`. libc++, libc++abi and compiler-rt are not named there: they are the C++ and compiler runtime that Emscripten links into a C++ program.

Each file is the upstream file, byte for byte, never edited. The URLs are GitHub's contents API, fetched with `Accept: application/vnd.github.raw+json`. For libjpeg and zlib the licence is part of the README. libjpeg and giflib come from the mirrors the build uses, not from the authors' own download pages.

## Missing

libtiff (https://gitlab.com/libtiff/libtiff, commit b51bb157123264e26d34c09cc673d213aea61fc7, file `LICENSE.md`) is compiled into the engine, and its licence text is not here: the network rule of the machine that fetched these files refuses gitlab.com. Until `libtiff.txt` is here, `copy-readers.mjs` publishes no file of the engine and `check_deploy.mjs` stops a folder that holds one. Add it as `libtiff.txt` with a row below, its library named `libtiff`.

## Files

| File | Library | Version | URL | Date | sha256 |
| --- | --- | --- | --- | --- | --- |
| tesseract.txt | Tesseract (Balearica fork) | 5.3.0, commit 2a9c1c49c360462733c386d2a44fcd22c4e21411 | https://api.github.com/repos/Balearica/tesseract/contents/LICENSE?ref=2a9c1c49c360462733c386d2a44fcd22c4e21411 | 2026-12-28 | cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30 |
| leptonica.txt | Leptonica | 1.83.0, commit 4af068b56a9674da915debea4ed7e1b9885b17e8 | https://api.github.com/repos/DanBloomberg/leptonica/contents/leptonica-license.txt?ref=4af068b56a9674da915debea4ed7e1b9885b17e8 | 2026-12-28 | 87829abb5bbb00b55a107365da89e9a33f86c4250169e5a1e5588505be7d5806 |
| libjpeg.txt | libjpeg | 9a, commit 6c0fcb8ddee365e7abc4d332662b06900612e923 | https://api.github.com/repos/LuaDist/libjpeg/contents/README?ref=6c0fcb8ddee365e7abc4d332662b06900612e923 | 2026-12-28 | c791da525733040e622ed257c7b096b8f5191b332604ead0c6bc2b54cbd8e0d1 |
| giflib.txt | giflib | 5.1.4, commit fa37672085ce4b3d62c51627ab3c8cf2dda8009a | https://api.github.com/repos/mirrorer/giflib/contents/COPYING?ref=fa37672085ce4b3d62c51627ab3c8cf2dda8009a | 2026-12-28 | 0c9b7990ecdca88b676db232c226548ac408b279f550d424d996f0d83591dd8e |
| libpng.txt | libpng | 1.6.38.git, commit a37d4836519517bdce6cb9d956092321eca3e73b | https://api.github.com/repos/pnggroup/libpng/contents/LICENSE?ref=a37d4836519517bdce6cb9d956092321eca3e73b | 2026-12-28 | 33ba4e187d8b0c8d7ab2bc2e522bb095219e03089e9aa0122b4fb9eb2b7de82b |
| libwebp.txt | libwebp | 1.2.2, commit 20ef03ee351d4ff03fc5ff3ec4804a879d1b9d5c | https://api.github.com/repos/webmproject/libwebp/contents/COPYING?ref=20ef03ee351d4ff03fc5ff3ec4804a879d1b9d5c | 2026-12-28 | 5aec868f669e384a22372a4e8a1a6cd7d44c64cd451f960ca69cc170d1e13acf |
| zlib.txt | zlib | 1.2.12, commit 21767c654d31d2dccdde4330529775c6c5fd5389 | https://api.github.com/repos/madler/zlib/contents/README?ref=21767c654d31d2dccdde4330529775c6c5fd5389 | 2026-12-28 | fc2c3368901700f0acdeb1d8afeaca5923296768ec6824ecdf627aac396001fd |
| openlibm.txt | openlibm | 0.8.0, commit ae2d91698508701c83cab83714d42a1146dccf85 | https://api.github.com/repos/JuliaMath/openlibm/contents/LICENSE.md?ref=ae2d91698508701c83cab83714d42a1146dccf85 | 2026-12-28 | b1843fbf5b03f519a5f0a44fce751bdd1022ae7148614923f9d6293e17a18b17 |
| emscripten.txt | Emscripten | tag 4.0.15 | https://api.github.com/repos/emscripten-core/emscripten/contents/LICENSE?ref=4.0.15 | 2026-12-28 | 620a78084fc7ca97c0b5dea9abf891f3ffcadfdbf305276f099c9c4e12fc1d86 |
| musl.txt | musl | as in Emscripten tag 4.0.15 | https://api.github.com/repos/emscripten-core/emscripten/contents/system/lib/libc/musl/COPYRIGHT?ref=4.0.15 | 2026-12-28 | f9bc4423732350eb0b3f7ed7e91d530298476f8fec0c6c427a1c04ade22655af |
| libcxx.txt | libc++ | as in Emscripten tag 4.0.15 | https://api.github.com/repos/emscripten-core/emscripten/contents/system/lib/libcxx/LICENSE.TXT?ref=4.0.15 | 2026-12-28 | 539dd7aed86e8a4f12cbdd0e6c50c189c7d74847e4fecc64ce2c6ee3a01da38b |
| libcxxabi.txt | libc++abi | as in Emscripten tag 4.0.15 | https://api.github.com/repos/emscripten-core/emscripten/contents/system/lib/libcxxabi/LICENSE.TXT?ref=4.0.15 | 2026-12-28 | e2b35be49f7284a45b7baca8fc7b3ab7440e7902392b2528a457816b5bb2a15c |
| compiler-rt.txt | compiler-rt | as in Emscripten tag 4.0.15 | https://api.github.com/repos/emscripten-core/emscripten/contents/system/lib/compiler-rt/LICENSE.TXT?ref=4.0.15 | 2026-12-28 | 1a8f1058753f1ba890de984e48f0242a3a5c29a6a8f2ed9fd813f36985387e8d |
