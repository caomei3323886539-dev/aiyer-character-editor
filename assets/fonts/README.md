# Embedded Android typography
Resource Han Rounded CN v0.990, SIL OFL 1.1. Generated WOFF2 derivatives use the Astral Rounded Compact name. Copyright and OFL license retained. Install 7-Zip, fonttools==4.60.1 and Brotli==1.1.0 before running python3 android/tools/prepare_rounded_fonts.py. Common CJK, kana, Latin, punctuation and source UI text are retained when available upstream; other characters may use system fallback. No generated font binaries are committed. Visual regression required before publication.

RC5.1: use GB2312 repertoire plus supported source UI/data characters and kana; remaining characters use system fallback. The Android staged optimizer accepts prebuilt WOFF2 instead of requiring obsolete TTF inputs. This is a candidate pending real build and device rendering tests.
