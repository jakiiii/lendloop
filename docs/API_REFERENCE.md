# Interface inventory

| Context   | Public functions (authentication unless stated)                                                                                                     |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity  | users:getCurrentUser, ensureCurrentUser, updateProfile                                                                                              |
| Catalogue | tools:listPublicTools (anonymous; name+category), listTools, getToolDetails, listMyTools, createTool, updateTool, deleteTool, removeListing (admin) |
| Borrowing | requests:createRequest, approveRequest, declineRequest, cancelRequest, listMyRequests, listIncomingRequests                                         |
| Loans     | loans:listMyLoans, getLoanDetails, markReturned, listAllLoans (admin)                                                                               |
| Admin     | admin:listUsers, listAllTools, setTrustedLender, listAutomation                                                                                     |

Notifications: notifications:listMine (recipient-scoped mock inbox).

Internal functions are restricted to trusted server-side Convex calls (including explicit local administrative CLI). They are not browser APIs.

| Method / path (Convex site port 3211)    | Signed operation                                       |
| ---------------------------------------- | ------------------------------------------------------ |
| GET /automation/overdue-loans?cursor=... | Paginated overdue references                           |
| POST /automation/reminders/claim         | {loanId} → {claimed,key?}                              |
| POST /automation/reminders/result        | {key,sent} → result                                    |
| POST /automation/events/result           | {eventId,sourceNonce} → idempotent notification result |

n8n: POST /webhook/lendloop/request-notification (port 5688). Incoming signatures require headers X-LendLoop-Timestamp, X-LendLoop-Nonce, X-LendLoop-Signature. Sign uppercase method, full path+query, timestamp, nonce, raw body joined by newline. No credentials in URLs.
