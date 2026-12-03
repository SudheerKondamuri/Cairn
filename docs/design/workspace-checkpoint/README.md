# Workspace overview checkpoint

[Landing page and populated overview at the same width](landing-and-workspace.jpg). Each panel is a 1440 × 900 browser capture. The left panel shows the public site.

| Workspace state | Light | Dark |
| --- | --- | --- |
| Fresh test account | [Empty](empty-light.png) | [Empty](empty-dark.png) |
| One completed review | [Populated](populated-light.png) | [Populated](populated-dark.png) |

[Mobile overview at 390 × 844](mobile.png) · [Cited result](result.png) · [Previous overview](before.png)

The account and uploaded Express source are test fixtures. The browser submitted the archive from `fixtures/audit_express_vulnerable` using the source predicate workflow. The local API, PostgreSQL, audit worker and offline scanner processed the review. The saved verdict was **Supported** and cited the explicit cookie setting at `src/admin.ts:11`. The report identifies the archive revision by its content digest. The mobile history link reopened that same saved report.
