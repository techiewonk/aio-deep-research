---
name: research-paper-retrieval
description: Resolve a research paper by DOI, arXiv ID or citation, retrieve a permitted full-text version, and record file identity and access outcomes. Use for obtaining papers or batch full-text acquisition.
---

# Retrieve research papers

## Inputs

Take a DOI, arXiv ID, citation, or paper worklist and the intended destination. Read title, year, author and requested version when supplied. Reuse copies the researcher has provided.

## Method

1. Resolve the publication identity and expected title before retrieving full text. Distinguish preprint, accepted manuscript, version of record and corrections.
2. Look for accessible institutional, publisher or open repository copies and label which version each provides. Use the supplied destination for file retrieval. Keep access-limited items in the worklist with the next lawful access option.
3. Verify the content type and actual document identity. Record any title mismatch or ambiguity and keep it visible for review.
4. Record source URL, retrieved version, timestamp and local path. Compute a checksum when a local file was retrieved, and distinguish each attempt from its final outcome.

## Output and acceptance

Return a retrieval ledger with one outcome per requested item and a path or access reason. A retrieved item needs a checked identity, version and location. Mark uncertain matches separately so evidence extraction can choose the right copy.

## Optional public adapter

The npm package includes a local command for explicitly authorized retrieval of a public, versioned modern arXiv PDF. From the package root, run `node adapters/fetch-public-file.mjs arxiv IDvVERSION SHA256 NEW-PDF --allow-network`. Supply a trusted digest for that version. The adapter refuses redirects, non-PDF responses, files over 25 MiB, mismatched bytes and existing destinations. It does not authenticate the title, negotiate access, or extract evidence; keep inaccessible records and verify document identity separately.
