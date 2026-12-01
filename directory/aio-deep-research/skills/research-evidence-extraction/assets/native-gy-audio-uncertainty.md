# Keep silence and missing captions distinct

From the source checkout, set `AIO_TEST_NATIVE_GY_AUDIO=1` and run `node --test test/research-evidence-extraction/scripts/check-native-gy-audio-uncertainty.test.mjs`. The replay builds a fixed toy WAV and [checks separate caption records](../scripts/check-native-gy-audio-uncertainty.mjs). It independently measures the all-zero PCM interval (samples 2,000 through 3,999, from 250 ms up to but not including 500 ms) and binds the WAV digest and both fictional exports. A caption that is mistimed, a low-confidence caption, silence, and a missing caption on nonsilent audio remain separate.

The original wording and supplied translation are retained with their own locators and conversion revisions. No speech recognition or translation service ran. The availability of a caption and the presence of sound do not prove the caption describes the waveform.
