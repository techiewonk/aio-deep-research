# Observe local dialog focus recovery

Use this synthetic browser fixture to compare keyboard entry and focus return. From the source checkout, select the absolute paths to a trusted installed Chromium executable (`AIO_TRUSTED_CHROMIUM`) and an existing disposable directory (`AIO_CHROMIUM_SCRATCH`), then run `node --test test/research-pilot-readiness/native-gy-focus-recovery.test.mjs`.

The test creates an isolated offline browser profile, records the product/version and exact fixture digest, and checks the tab sequence and two ways of closing the dialog. In the broken control, focus goes to the wrong target. The reference control returns focus to the opener. The observation is automated and specific to the tested build and browser; manual keyboard retest, other devices and browser/screen-reader combinations were not tested. Do not use this as a conformance statement.
