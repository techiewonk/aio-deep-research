# Observed synthetic workspace restore

This local drill measures recovery from a generated archive into a new, empty workspace. It checks whether the restored workspace is eligible for human review, not whether any follow-on action is authorized. The drill takes no user archives or source workspaces and uses only Node and the checkout’s `memory/checkpoint.mjs` checker. Selecting the opt-in authorizes only these fixed fixtures.

## Run from the checkout

In PowerShell, set `$node` to the absolute path of your trusted, preinstalled Node executable and `$scratch` to an existing, trusted, disposable local scratch directory outside the checkout. Do not use a workspace or a drive root as scratch. From the checkout root:

```powershell
$env:AIO_NATIVE_RESTORE_OBSERVATION = '1'
$env:AIO_NATIVE_RESTORE_SCRATCH = $scratch
& $node ./skills/research-checkpoint-resume/scripts/check-native-observed-restore-observation.mjs
```

To assert the receipts in a development checkout that includes the tests, run `& $node --test ./test/research-checkpoint-resume/scripts/check-native-observed-restore-observation.test.mjs` with the same opt-ins. The checker emits a JSON array of observations; the intentionally blocked cases are outcomes in that array, not CLI errors. Clear the opt-in variables after the drill.

The checker generates a complete source checkpoint independently of each gzip archive’s member list. It checks the staged archive digest and validates every member against fixed names and bytes before writing anything to the empty destination. It writes only checkpoint-listed members, checks the digests of the files read back from disk, and invokes the existing checkpoint checker in the restored workspace. It does not modify the generated source after staging or copy from it during restoration. Cleanup removes only the uniquely created drill directory.

`recoveryMs` is monotonic elapsed time from destination creation through archive read, restore, digest check, and (only for an otherwise eligible candidate) the local handoff query, rounded up to milliseconds. `dataAgeMs` is the observed wall-clock time minus the capture timestamp stored in the archive. The fixture uses capture offsets of one second or one day; it does not wait a day or change the system clock. The fixture objectives are at most 300,000 ms data age and 15,000 ms recovery time, except for the zero-ms recovery limit used as a negative control. These are fixture limits, not production recovery targets.

## Expected observations

| Case | Expected gate outcome |
| --- | --- |
| Complete | Both files match the checkpoint; both time limits hold; `next` is eligible for human review only. |
| Missing and extra | Required `results.json` is missing; unauthorized `unlisted.txt` is reported separately and never written; the checkpoint reports the missing file and `next` is null. |
| Extra only | All required digests pass, but the undeclared member by itself blocks `next`. |
| Older | The complete archive passes checkpoint digest checks and the recovery-time limit; its recorded capture time exceeds the age objective and `next` is null. |
| Recovery limit | All required digests and the age objective pass; measured recovery exceeds the zero-ms limit and `next` is null. |

The table lists expected assertions, not run results. Production restore, real-user and rights/approval evidence, manual checks, and assistive-technology observations are not run by this drill.
