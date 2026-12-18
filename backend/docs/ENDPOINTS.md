# Daftar endpoint SIMUTU

Semua path berawalan `/api` kecuali `/`. Contoh body lengkap tersedia dalam koleksi Postman. Lihat [panduan](API.md).

| Method | Path | Akses | Sukses | Field body |
|---|---|---|---|---|
| GET | `/` | Publik | 200 | - |
| GET | `/health` | Publik | 200 | - |
| POST | `/auth/login` | Publik | 200 | email, password |
| GET | `/auth/me` | Internal | 200 | - |
| GET | `/roles` | Super Admin | 200 | - |
| GET | `/users` | Super Admin | 200 | - |
| GET | `/users/:id` | Super Admin | 200 | - |
| POST | `/users` | Super Admin | 201 | full_name, email, password, role, unit_id, program_id |
| PUT | `/users/:id` | Super Admin | 200 | full_name, email, role, unit_id, program_id |
| PATCH | `/users/:id/status` | Super Admin | 200 | is_active |
| PATCH | `/users/:id/reset-password` | Super Admin | 200 | password |
| GET | `/faculties` | Super Admin | 200 | - |
| GET | `/faculties/:id` | Super Admin | 200 | - |
| POST | `/faculties` | Super Admin | 201 | faculty_code, faculty_name |
| PUT | `/faculties/:id` | Super Admin | 200 | faculty_code, faculty_name |
| GET | `/study-programs` | Super Admin | 200 | - |
| GET | `/study-programs/:id` | Super Admin | 200 | - |
| POST | `/study-programs` | Super Admin | 201 | program_code, program_name, degree_level, faculty_id |
| PUT | `/study-programs/:id` | Super Admin | 200 | program_code, program_name, degree_level, faculty_id |
| GET | `/units` | Super Admin | 200 | - |
| GET | `/units/:id` | Super Admin | 200 | - |
| POST | `/units` | Super Admin | 201 | unit_code, unit_name, unit_type, parent_id, faculty_id |
| PUT | `/units/:id` | Super Admin | 200 | unit_code, unit_name, unit_type, parent_id, faculty_id |
| GET | `/study-programs/:id/unit` | Super Admin | 200 | - |
| PUT | `/study-programs/:id/unit` | Super Admin | 200 | unit_id |
| GET | `/positions` | Super Admin | 200 | - |
| POST | `/positions` | Super Admin | 201 | title, role, unit_id |
| GET | `/positions/:id/terms` | Super Admin | 200 | - |
| GET | `/my-terms` | Internal | 200 | - |
| POST | `/positions/:id/terms` | Super Admin | 201 | user_id, ends_on, previous_term_id |
| PATCH | `/positions/:id/revoke` | Super Admin | 200 | term_id |
| GET | `/periods` | Internal | 200 | - |
| GET | `/periods/active` | Internal | 200 | - |
| GET | `/periods/:id` | Internal | 200 | - |
| POST | `/periods` | Super Admin | 201 | annual_start |
| PATCH | `/periods/:id/activate` | Super Admin | 200 | - |
| POST | `/standards` | Super Admin | 201 | standard_code, standard_name, standard_category, standard_statement |
| POST | `/standards/:id/versions` | Super Admin | 201 | standard_statement |
| GET | `/standards` | Super Admin | 200 | - |
| POST | `/indicators` | Super Admin | 201 | version_id, indicator_code, indicator_name, measurement_unit, measurement_method |
| GET | `/indicators` | Super Admin | 200 | - |
| POST | `/standard-assignments` | Super Admin | 201 | period_id, assignments |
| GET | `/standard-assignments` | Pejabat unit atau Super Admin | 200 | - |
| GET | `/standard-assignments/:id` | Pejabat unit atau Super Admin | 200 | - |
| GET | `/targets` | Pejabat unit atau Super Admin | 200 | - |
| POST | `/documents` | Super Admin | 201 | period_id, version_id, document_title, document_category, url |
| GET | `/documents` | Pejabat unit atau Super Admin | 200 | - |
| GET | `/implementations` | Pejabat unit atau Super Admin | 200 | - |
| GET | `/implementations/:id` | Pejabat unit atau Super Admin | 200 | - |
| POST | `/implementations` | Pejabat unit | 201 | assignment_id, description, realizations |
| PUT | `/realizations/:id` | Pejabat unit | 200 | realization_value, notes |
| POST | `/evidence` | Pejabat unit | 201 | realization_id, document_title, url, description |
| PATCH | `/implementations/:id/submit` | Pejabat unit | 200 | - |
| POST | `/evaluations` | Super Admin | 201 | implementation_id, evaluator_term_id |
| GET | `/evaluations` | Evaluator ditugaskan atau Super Admin | 200 | - |
| GET | `/evaluations/:id` | Evaluator ditugaskan atau Super Admin | 200 | - |
| PATCH | `/evaluations/:id` | Evaluator ditugaskan | 200 | evaluation_result, recommendation, details |
| GET | `/evaluations/:id/ai-suggestions` | Evaluator ditugaskan atau Super Admin | 200 | - |
| POST | `/evaluations/:id/ai-suggestions` | Evaluator ditugaskan | 201 | request_id, confirm_regeneration |
| POST | `/ami` | Super Admin | 201 | period_id, unit_id, schedule_name, audit_date, auditor_term_id, questions |
| GET | `/ami` | Auditor ditugaskan atau Super Admin | 200 | - |
| GET | `/ami/:id` | Auditor ditugaskan atau Super Admin | 200 | - |
| GET | `/ami/:id/reports/:report` | Auditor ditugaskan atau Super Admin | 200 | - |
| POST | `/ami/:id/findings` | Auditor ditugaskan | 201 | instrument_id, finding_description, recommendation |
| POST | `/corrective-actions` | Super Admin | 201 | finding_id, evaluation_detail_id, responsible_user_id, due_date, root_cause, corrective_action |
| GET | `/corrective-actions` | Super Admin | 200 | - |
| POST | `/corrective-actions/:id/evidence` | Super Admin | 201 | description, url |
| POST | `/corrective-actions/:id/verification-drafts` | Super Admin | 201 | notes |
| POST | `/improvements` | Super Admin | 201 | evaluation_id, action_id, proposal_title, improvement_reason, proposed_improvement, proposed_indicator, proposed_target, next_version_id |
| GET | `/improvements` | Super Admin | 200 | - |
| GET | `/dashboard` | Jabatan atau penugasan atau Super Admin | 200 | - |
| GET | `/reports` | Jabatan atau penugasan atau Super Admin | 200 | - |
| POST | `/publications` | Super Admin | 201 | category, title, content, approval_reference, confirmed |
| PATCH | `/publications/:id/withdraw` | Super Admin | 200 | - |
| POST | `/document-imports` | Super Admin | 201 | - |
| GET | `/document-imports` | Super Admin | 200 | - |
| GET | `/document-imports/:id` | Super Admin | 200 | - |
| PATCH | `/document-imports/:id/rows` | Super Admin | 200 | rows |
| DELETE | `/document-imports/:id/rows/:rowId` | Super Admin | 200 | - |
| POST | `/document-imports/:id/confirm` | Super Admin | 200 | - |
| POST | `/document-imports/:id/cancel` | Super Admin | 200 | - |
| GET | `/public/profile` | Publik | 200 | - |
| GET | `/public/news` | Publik | 200 | - |
| GET | `/public/accreditations` | Publik | 200 | - |
| GET | `/public/standards` | Publik | 200 | - |
| GET | `/public/documents` | Publik | 200 | - |
