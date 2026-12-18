--
-- PostgreSQL database dump
--

-- Dumped from database version 17.11
-- Dumped by pg_dump version 17.11

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--

-- *not* creating schema, since initdb creates it


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: activity_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.activity_logs (
    id bigint NOT NULL,
    user_id bigint,
    activity character varying(255) NOT NULL,
    table_name character varying(100),
    record_id bigint,
    old_data jsonb,
    new_data jsonb,
    ip_address inet,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: activity_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.activity_logs ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.activity_logs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: ami_assignments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ami_assignments (
    id bigint NOT NULL,
    schedule_id bigint NOT NULL,
    auditor_id bigint NOT NULL,
    auditor_role character varying(50) DEFAULT 'auditor'::character varying,
    assigned_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: ami_assignments_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.ami_assignments ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.ami_assignments_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: ami_findings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ami_findings (
    id bigint NOT NULL,
    schedule_id bigint NOT NULL,
    instrument_id bigint,
    standard_id bigint,
    finding_code character varying(50),
    finding_type character varying(50),
    finding_description text NOT NULL,
    evidence_description text,
    recommendation text,
    severity character varying(30),
    status character varying(30) DEFAULT 'open'::character varying,
    auditor_id bigint,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: ami_findings_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.ami_findings ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.ami_findings_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: ami_instruments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ami_instruments (
    id bigint NOT NULL,
    standard_id bigint,
    question_code character varying(50),
    audit_question text NOT NULL,
    assessment_criteria text,
    question_weight numeric(8,2),
    is_active boolean DEFAULT true
);


--
-- Name: ami_instruments_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.ami_instruments ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.ami_instruments_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: ami_schedules; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ami_schedules (
    id bigint NOT NULL,
    schedule_name character varying(200) NOT NULL,
    period_id bigint,
    unit_id bigint,
    audit_date date,
    audit_scope text,
    status character varying(30) DEFAULT 'planned'::character varying,
    created_by bigint,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: ami_schedules_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.ami_schedules ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.ami_schedules_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: corrective_actions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.corrective_actions (
    id bigint NOT NULL,
    finding_id bigint NOT NULL,
    root_cause text,
    corrective_action text NOT NULL,
    responsible_unit_id bigint,
    responsible_user_id bigint,
    start_date date,
    due_date date,
    status character varying(30) DEFAULT 'planned'::character varying,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: corrective_actions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.corrective_actions ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.corrective_actions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: documents; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.documents (
    id bigint NOT NULL,
    document_code character varying(50),
    document_title character varying(255) NOT NULL,
    document_category character varying(100),
    description text,
    file_path text NOT NULL,
    version_number character varying(30),
    status character varying(30) DEFAULT 'active'::character varying,
    uploaded_by bigint,
    uploaded_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: documents_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.documents ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.documents_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: evaluation_details; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.evaluation_details (
    id bigint NOT NULL,
    evaluation_id bigint NOT NULL,
    indicator_id bigint,
    target_value numeric(15,2),
    realization_value numeric(15,2),
    achievement_percentage numeric(8,2),
    evaluation_status character varying(50),
    findings text,
    notes text
);


--
-- Name: evaluation_details_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.evaluation_details ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.evaluation_details_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: evaluations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.evaluations (
    id bigint NOT NULL,
    standard_id bigint NOT NULL,
    period_id bigint NOT NULL,
    unit_id bigint,
    evaluation_type character varying(50) NOT NULL,
    evaluation_date date,
    evaluation_result text,
    recommendation text,
    status character varying(30) DEFAULT 'draft'::character varying,
    evaluator_id bigint,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: evaluations_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.evaluations ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.evaluations_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: evidence_documents; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.evidence_documents (
    id bigint NOT NULL,
    realization_id bigint,
    document_title character varying(255) NOT NULL,
    original_filename character varying(255),
    stored_filename character varying(255),
    file_path text NOT NULL,
    file_type character varying(100),
    file_size bigint,
    uploaded_by bigint,
    uploaded_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    verification_status character varying(30) DEFAULT 'pending'::character varying,
    verified_by bigint,
    verified_at timestamp without time zone
);


--
-- Name: evidence_documents_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.evidence_documents ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.evidence_documents_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: faculties; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.faculties (
    id bigint NOT NULL,
    faculty_code character varying(30),
    faculty_name character varying(200) NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: faculties_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.faculties ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.faculties_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: follow_up_evidence; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.follow_up_evidence (
    id bigint NOT NULL,
    corrective_action_id bigint NOT NULL,
    evidence_description text,
    file_path text,
    uploaded_by bigint,
    uploaded_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: follow_up_evidence_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.follow_up_evidence ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.follow_up_evidence_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: follow_up_verifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.follow_up_verifications (
    id bigint NOT NULL,
    corrective_action_id bigint NOT NULL,
    verification_result character varying(50),
    verification_notes text,
    verified_by bigint,
    verified_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: follow_up_verifications_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.follow_up_verifications ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.follow_up_verifications_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: implementations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.implementations (
    id bigint NOT NULL,
    standard_id bigint NOT NULL,
    period_id bigint NOT NULL,
    unit_id bigint NOT NULL,
    implementation_date date,
    description text,
    status character varying(30) DEFAULT 'draft'::character varying,
    submitted_by bigint,
    submitted_at timestamp without time zone,
    verified_by bigint,
    verified_at timestamp without time zone,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: implementations_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.implementations ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.implementations_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: improvement_proposals; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.improvement_proposals (
    id bigint NOT NULL,
    standard_id bigint NOT NULL,
    period_id bigint,
    proposal_title character varying(255) NOT NULL,
    current_condition text,
    improvement_reason text,
    proposed_improvement text NOT NULL,
    proposed_target numeric(15,2),
    status character varying(30) DEFAULT 'draft'::character varying,
    proposed_by bigint,
    reviewed_by bigint,
    reviewed_at timestamp without time zone,
    approved_by bigint,
    approved_at timestamp without time zone,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: improvement_proposals_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.improvement_proposals ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.improvement_proposals_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: improvement_reviews; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.improvement_reviews (
    id bigint NOT NULL,
    proposal_id bigint NOT NULL,
    review_result text,
    effectiveness_notes text,
    reviewer_id bigint,
    review_date date,
    status character varying(30) DEFAULT 'draft'::character varying
);


--
-- Name: improvement_reviews_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.improvement_reviews ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.improvement_reviews_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: indicator_realizations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.indicator_realizations (
    id bigint NOT NULL,
    implementation_id bigint NOT NULL,
    indicator_id bigint NOT NULL,
    target_value numeric(15,2),
    realization_value numeric(15,2),
    achievement_percentage numeric(8,2),
    notes text,
    status character varying(30) DEFAULT 'draft'::character varying,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: indicator_realizations_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.indicator_realizations ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.indicator_realizations_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: notifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notifications (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    title character varying(255) NOT NULL,
    message text,
    notification_type character varying(50),
    reference_table character varying(100),
    reference_id bigint,
    is_read boolean DEFAULT false,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: notifications_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.notifications ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.notifications_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: organizational_units; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organizational_units (
    id bigint NOT NULL,
    unit_code character varying(30),
    unit_name character varying(200) NOT NULL,
    unit_type character varying(50) NOT NULL,
    parent_id bigint,
    faculty_id bigint,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: organizational_units_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.organizational_units ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.organizational_units_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: periods; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.periods (
    id bigint NOT NULL,
    period_name character varying(100) NOT NULL,
    academic_year character varying(20),
    start_date date NOT NULL,
    end_date date NOT NULL,
    status character varying(30) DEFAULT 'draft'::character varying,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT periods_check CHECK ((end_date >= start_date))
);


--
-- Name: periods_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.periods ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.periods_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: permissions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.permissions (
    id bigint NOT NULL,
    permission_name character varying(100) NOT NULL,
    description text
);


--
-- Name: permissions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.permissions ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.permissions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: quality_standards; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.quality_standards (
    id bigint NOT NULL,
    standard_code character varying(50) NOT NULL,
    standard_name character varying(255) NOT NULL,
    standard_category character varying(100),
    standard_statement text NOT NULL,
    description text,
    responsible_unit_id bigint,
    status character varying(30) DEFAULT 'draft'::character varying,
    created_by bigint,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: quality_standards_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.quality_standards ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.quality_standards_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: role_permissions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.role_permissions (
    role_id bigint NOT NULL,
    permission_id bigint NOT NULL
);


--
-- Name: roles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.roles (
    id bigint NOT NULL,
    role_name character varying(100) NOT NULL,
    description text,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: roles_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.roles ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.roles_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: rtms; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.rtms (
    id bigint NOT NULL,
    meeting_title character varying(255) NOT NULL,
    period_id bigint,
    meeting_date date,
    location character varying(255),
    agenda text,
    meeting_results text,
    decisions text,
    minutes_file text,
    created_by bigint,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: rtms_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.rtms ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.rtms_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: standard_indicators; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.standard_indicators (
    id bigint NOT NULL,
    standard_id bigint NOT NULL,
    indicator_code character varying(50),
    indicator_name character varying(255) NOT NULL,
    indicator_description text,
    measurement_unit character varying(50),
    measurement_method text,
    measurement_direction character varying(20) DEFAULT 'higher'::character varying,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: standard_indicators_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.standard_indicators ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.standard_indicators_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: standard_targets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.standard_targets (
    id bigint NOT NULL,
    indicator_id bigint NOT NULL,
    period_id bigint NOT NULL,
    unit_id bigint,
    target_value numeric(15,2) NOT NULL,
    target_notes text,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: standard_targets_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.standard_targets ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.standard_targets_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: standard_versions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.standard_versions (
    id bigint NOT NULL,
    standard_id bigint NOT NULL,
    version_number integer NOT NULL,
    standard_statement text NOT NULL,
    revision_notes text,
    effective_date date,
    approval_status character varying(30) DEFAULT 'draft'::character varying,
    approved_by bigint,
    approved_at timestamp without time zone,
    created_by bigint,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: standard_versions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.standard_versions ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.standard_versions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: study_programs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.study_programs (
    id bigint NOT NULL,
    program_code character varying(30),
    program_name character varying(200) NOT NULL,
    degree_level character varying(30),
    faculty_id bigint,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: study_programs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.study_programs ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.study_programs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: user_roles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_roles (
    user_id bigint NOT NULL,
    role_id bigint NOT NULL
);


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id bigint NOT NULL,
    full_name character varying(200) NOT NULL,
    email character varying(200) NOT NULL,
    password_hash text NOT NULL,
    phone character varying(30),
    "position" character varying(150),
    unit_id bigint,
    program_id bigint,
    is_active boolean DEFAULT true,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.users ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.users_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: activity_logs activity_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activity_logs
    ADD CONSTRAINT activity_logs_pkey PRIMARY KEY (id);


--
-- Name: ami_assignments ami_assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ami_assignments
    ADD CONSTRAINT ami_assignments_pkey PRIMARY KEY (id);


--
-- Name: ami_assignments ami_assignments_schedule_id_auditor_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ami_assignments
    ADD CONSTRAINT ami_assignments_schedule_id_auditor_id_key UNIQUE (schedule_id, auditor_id);


--
-- Name: ami_findings ami_findings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ami_findings
    ADD CONSTRAINT ami_findings_pkey PRIMARY KEY (id);


--
-- Name: ami_instruments ami_instruments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ami_instruments
    ADD CONSTRAINT ami_instruments_pkey PRIMARY KEY (id);


--
-- Name: ami_schedules ami_schedules_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ami_schedules
    ADD CONSTRAINT ami_schedules_pkey PRIMARY KEY (id);


--
-- Name: corrective_actions corrective_actions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.corrective_actions
    ADD CONSTRAINT corrective_actions_pkey PRIMARY KEY (id);


--
-- Name: documents documents_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.documents
    ADD CONSTRAINT documents_pkey PRIMARY KEY (id);


--
-- Name: evaluation_details evaluation_details_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.evaluation_details
    ADD CONSTRAINT evaluation_details_pkey PRIMARY KEY (id);


--
-- Name: evaluations evaluations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.evaluations
    ADD CONSTRAINT evaluations_pkey PRIMARY KEY (id);


--
-- Name: evidence_documents evidence_documents_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.evidence_documents
    ADD CONSTRAINT evidence_documents_pkey PRIMARY KEY (id);


--
-- Name: faculties faculties_faculty_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.faculties
    ADD CONSTRAINT faculties_faculty_code_key UNIQUE (faculty_code);


--
-- Name: faculties faculties_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.faculties
    ADD CONSTRAINT faculties_pkey PRIMARY KEY (id);


--
-- Name: follow_up_evidence follow_up_evidence_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.follow_up_evidence
    ADD CONSTRAINT follow_up_evidence_pkey PRIMARY KEY (id);


--
-- Name: follow_up_verifications follow_up_verifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.follow_up_verifications
    ADD CONSTRAINT follow_up_verifications_pkey PRIMARY KEY (id);


--
-- Name: implementations implementations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.implementations
    ADD CONSTRAINT implementations_pkey PRIMARY KEY (id);


--
-- Name: implementations implementations_standard_id_period_id_unit_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.implementations
    ADD CONSTRAINT implementations_standard_id_period_id_unit_id_key UNIQUE (standard_id, period_id, unit_id);


--
-- Name: improvement_proposals improvement_proposals_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.improvement_proposals
    ADD CONSTRAINT improvement_proposals_pkey PRIMARY KEY (id);


--
-- Name: improvement_reviews improvement_reviews_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.improvement_reviews
    ADD CONSTRAINT improvement_reviews_pkey PRIMARY KEY (id);


--
-- Name: indicator_realizations indicator_realizations_implementation_id_indicator_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.indicator_realizations
    ADD CONSTRAINT indicator_realizations_implementation_id_indicator_id_key UNIQUE (implementation_id, indicator_id);


--
-- Name: indicator_realizations indicator_realizations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.indicator_realizations
    ADD CONSTRAINT indicator_realizations_pkey PRIMARY KEY (id);


--
-- Name: notifications notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);


--
-- Name: organizational_units organizational_units_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organizational_units
    ADD CONSTRAINT organizational_units_pkey PRIMARY KEY (id);


--
-- Name: organizational_units organizational_units_unit_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organizational_units
    ADD CONSTRAINT organizational_units_unit_code_key UNIQUE (unit_code);


--
-- Name: periods periods_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.periods
    ADD CONSTRAINT periods_pkey PRIMARY KEY (id);


--
-- Name: permissions permissions_permission_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.permissions
    ADD CONSTRAINT permissions_permission_name_key UNIQUE (permission_name);


--
-- Name: permissions permissions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.permissions
    ADD CONSTRAINT permissions_pkey PRIMARY KEY (id);


--
-- Name: quality_standards quality_standards_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quality_standards
    ADD CONSTRAINT quality_standards_pkey PRIMARY KEY (id);


--
-- Name: quality_standards quality_standards_standard_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quality_standards
    ADD CONSTRAINT quality_standards_standard_code_key UNIQUE (standard_code);


--
-- Name: role_permissions role_permissions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT role_permissions_pkey PRIMARY KEY (role_id, permission_id);


--
-- Name: roles roles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_pkey PRIMARY KEY (id);


--
-- Name: roles roles_role_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_role_name_key UNIQUE (role_name);


--
-- Name: rtms rtms_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rtms
    ADD CONSTRAINT rtms_pkey PRIMARY KEY (id);


--
-- Name: standard_indicators standard_indicators_indicator_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.standard_indicators
    ADD CONSTRAINT standard_indicators_indicator_code_key UNIQUE (indicator_code);


--
-- Name: standard_indicators standard_indicators_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.standard_indicators
    ADD CONSTRAINT standard_indicators_pkey PRIMARY KEY (id);


--
-- Name: standard_targets standard_targets_indicator_id_period_id_unit_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.standard_targets
    ADD CONSTRAINT standard_targets_indicator_id_period_id_unit_id_key UNIQUE (indicator_id, period_id, unit_id);


--
-- Name: standard_targets standard_targets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.standard_targets
    ADD CONSTRAINT standard_targets_pkey PRIMARY KEY (id);


--
-- Name: standard_versions standard_versions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.standard_versions
    ADD CONSTRAINT standard_versions_pkey PRIMARY KEY (id);


--
-- Name: standard_versions standard_versions_standard_id_version_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.standard_versions
    ADD CONSTRAINT standard_versions_standard_id_version_number_key UNIQUE (standard_id, version_number);


--
-- Name: study_programs study_programs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.study_programs
    ADD CONSTRAINT study_programs_pkey PRIMARY KEY (id);


--
-- Name: study_programs study_programs_program_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.study_programs
    ADD CONSTRAINT study_programs_program_code_key UNIQUE (program_code);


--
-- Name: user_roles user_roles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_pkey PRIMARY KEY (user_id, role_id);


--
-- Name: users users_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_key UNIQUE (email);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: idx_ami_schedule_period; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ami_schedule_period ON public.ami_schedules USING btree (period_id);


--
-- Name: idx_corrective_finding; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_corrective_finding ON public.corrective_actions USING btree (finding_id);


--
-- Name: idx_evaluations_period; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_evaluations_period ON public.evaluations USING btree (period_id);


--
-- Name: idx_findings_schedule; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_findings_schedule ON public.ami_findings USING btree (schedule_id);


--
-- Name: idx_implementations_period; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_implementations_period ON public.implementations USING btree (period_id);


--
-- Name: idx_implementations_unit; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_implementations_unit ON public.implementations USING btree (unit_id);


--
-- Name: idx_indicators_standard; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_indicators_standard ON public.standard_indicators USING btree (standard_id);


--
-- Name: idx_logs_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_logs_created ON public.activity_logs USING btree (created_at);


--
-- Name: idx_logs_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_logs_user ON public.activity_logs USING btree (user_id);


--
-- Name: idx_notifications_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_notifications_user ON public.notifications USING btree (user_id, is_read);


--
-- Name: idx_realizations_implementation; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_realizations_implementation ON public.indicator_realizations USING btree (implementation_id);


--
-- Name: idx_standards_code; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_standards_code ON public.quality_standards USING btree (standard_code);


--
-- Name: idx_targets_period; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_targets_period ON public.standard_targets USING btree (period_id);


--
-- Name: idx_users_email; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_users_email ON public.users USING btree (email);


--
-- Name: idx_users_unit; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_users_unit ON public.users USING btree (unit_id);


--
-- Name: activity_logs activity_logs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activity_logs
    ADD CONSTRAINT activity_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: ami_assignments ami_assignments_auditor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ami_assignments
    ADD CONSTRAINT ami_assignments_auditor_id_fkey FOREIGN KEY (auditor_id) REFERENCES public.users(id);


--
-- Name: ami_assignments ami_assignments_schedule_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ami_assignments
    ADD CONSTRAINT ami_assignments_schedule_id_fkey FOREIGN KEY (schedule_id) REFERENCES public.ami_schedules(id);


--
-- Name: ami_findings ami_findings_auditor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ami_findings
    ADD CONSTRAINT ami_findings_auditor_id_fkey FOREIGN KEY (auditor_id) REFERENCES public.users(id);


--
-- Name: ami_findings ami_findings_instrument_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ami_findings
    ADD CONSTRAINT ami_findings_instrument_id_fkey FOREIGN KEY (instrument_id) REFERENCES public.ami_instruments(id);


--
-- Name: ami_findings ami_findings_schedule_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ami_findings
    ADD CONSTRAINT ami_findings_schedule_id_fkey FOREIGN KEY (schedule_id) REFERENCES public.ami_schedules(id);


--
-- Name: ami_findings ami_findings_standard_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ami_findings
    ADD CONSTRAINT ami_findings_standard_id_fkey FOREIGN KEY (standard_id) REFERENCES public.quality_standards(id);


--
-- Name: ami_instruments ami_instruments_standard_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ami_instruments
    ADD CONSTRAINT ami_instruments_standard_id_fkey FOREIGN KEY (standard_id) REFERENCES public.quality_standards(id);


--
-- Name: ami_schedules ami_schedules_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ami_schedules
    ADD CONSTRAINT ami_schedules_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: ami_schedules ami_schedules_period_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ami_schedules
    ADD CONSTRAINT ami_schedules_period_id_fkey FOREIGN KEY (period_id) REFERENCES public.periods(id);


--
-- Name: ami_schedules ami_schedules_unit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ami_schedules
    ADD CONSTRAINT ami_schedules_unit_id_fkey FOREIGN KEY (unit_id) REFERENCES public.organizational_units(id);


--
-- Name: corrective_actions corrective_actions_finding_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.corrective_actions
    ADD CONSTRAINT corrective_actions_finding_id_fkey FOREIGN KEY (finding_id) REFERENCES public.ami_findings(id);


--
-- Name: corrective_actions corrective_actions_responsible_unit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.corrective_actions
    ADD CONSTRAINT corrective_actions_responsible_unit_id_fkey FOREIGN KEY (responsible_unit_id) REFERENCES public.organizational_units(id);


--
-- Name: corrective_actions corrective_actions_responsible_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.corrective_actions
    ADD CONSTRAINT corrective_actions_responsible_user_id_fkey FOREIGN KEY (responsible_user_id) REFERENCES public.users(id);


--
-- Name: documents documents_uploaded_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.documents
    ADD CONSTRAINT documents_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES public.users(id);


--
-- Name: evaluation_details evaluation_details_evaluation_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.evaluation_details
    ADD CONSTRAINT evaluation_details_evaluation_id_fkey FOREIGN KEY (evaluation_id) REFERENCES public.evaluations(id);


--
-- Name: evaluation_details evaluation_details_indicator_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.evaluation_details
    ADD CONSTRAINT evaluation_details_indicator_id_fkey FOREIGN KEY (indicator_id) REFERENCES public.standard_indicators(id);


--
-- Name: evaluations evaluations_evaluator_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.evaluations
    ADD CONSTRAINT evaluations_evaluator_id_fkey FOREIGN KEY (evaluator_id) REFERENCES public.users(id);


--
-- Name: evaluations evaluations_period_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.evaluations
    ADD CONSTRAINT evaluations_period_id_fkey FOREIGN KEY (period_id) REFERENCES public.periods(id);


--
-- Name: evaluations evaluations_standard_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.evaluations
    ADD CONSTRAINT evaluations_standard_id_fkey FOREIGN KEY (standard_id) REFERENCES public.quality_standards(id);


--
-- Name: evaluations evaluations_unit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.evaluations
    ADD CONSTRAINT evaluations_unit_id_fkey FOREIGN KEY (unit_id) REFERENCES public.organizational_units(id);


--
-- Name: evidence_documents evidence_documents_realization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.evidence_documents
    ADD CONSTRAINT evidence_documents_realization_id_fkey FOREIGN KEY (realization_id) REFERENCES public.indicator_realizations(id);


--
-- Name: evidence_documents evidence_documents_uploaded_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.evidence_documents
    ADD CONSTRAINT evidence_documents_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES public.users(id);


--
-- Name: evidence_documents evidence_documents_verified_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.evidence_documents
    ADD CONSTRAINT evidence_documents_verified_by_fkey FOREIGN KEY (verified_by) REFERENCES public.users(id);


--
-- Name: follow_up_evidence follow_up_evidence_corrective_action_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.follow_up_evidence
    ADD CONSTRAINT follow_up_evidence_corrective_action_id_fkey FOREIGN KEY (corrective_action_id) REFERENCES public.corrective_actions(id);


--
-- Name: follow_up_evidence follow_up_evidence_uploaded_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.follow_up_evidence
    ADD CONSTRAINT follow_up_evidence_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES public.users(id);


--
-- Name: follow_up_verifications follow_up_verifications_corrective_action_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.follow_up_verifications
    ADD CONSTRAINT follow_up_verifications_corrective_action_id_fkey FOREIGN KEY (corrective_action_id) REFERENCES public.corrective_actions(id);


--
-- Name: follow_up_verifications follow_up_verifications_verified_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.follow_up_verifications
    ADD CONSTRAINT follow_up_verifications_verified_by_fkey FOREIGN KEY (verified_by) REFERENCES public.users(id);


--
-- Name: implementations implementations_period_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.implementations
    ADD CONSTRAINT implementations_period_id_fkey FOREIGN KEY (period_id) REFERENCES public.periods(id);


--
-- Name: implementations implementations_standard_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.implementations
    ADD CONSTRAINT implementations_standard_id_fkey FOREIGN KEY (standard_id) REFERENCES public.quality_standards(id);


--
-- Name: implementations implementations_submitted_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.implementations
    ADD CONSTRAINT implementations_submitted_by_fkey FOREIGN KEY (submitted_by) REFERENCES public.users(id);


--
-- Name: implementations implementations_unit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.implementations
    ADD CONSTRAINT implementations_unit_id_fkey FOREIGN KEY (unit_id) REFERENCES public.organizational_units(id);


--
-- Name: implementations implementations_verified_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.implementations
    ADD CONSTRAINT implementations_verified_by_fkey FOREIGN KEY (verified_by) REFERENCES public.users(id);


--
-- Name: improvement_proposals improvement_proposals_approved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.improvement_proposals
    ADD CONSTRAINT improvement_proposals_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES public.users(id);


--
-- Name: improvement_proposals improvement_proposals_period_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.improvement_proposals
    ADD CONSTRAINT improvement_proposals_period_id_fkey FOREIGN KEY (period_id) REFERENCES public.periods(id);


--
-- Name: improvement_proposals improvement_proposals_proposed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.improvement_proposals
    ADD CONSTRAINT improvement_proposals_proposed_by_fkey FOREIGN KEY (proposed_by) REFERENCES public.users(id);


--
-- Name: improvement_proposals improvement_proposals_reviewed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.improvement_proposals
    ADD CONSTRAINT improvement_proposals_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES public.users(id);


--
-- Name: improvement_proposals improvement_proposals_standard_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.improvement_proposals
    ADD CONSTRAINT improvement_proposals_standard_id_fkey FOREIGN KEY (standard_id) REFERENCES public.quality_standards(id);


--
-- Name: improvement_reviews improvement_reviews_proposal_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.improvement_reviews
    ADD CONSTRAINT improvement_reviews_proposal_id_fkey FOREIGN KEY (proposal_id) REFERENCES public.improvement_proposals(id);


--
-- Name: improvement_reviews improvement_reviews_reviewer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.improvement_reviews
    ADD CONSTRAINT improvement_reviews_reviewer_id_fkey FOREIGN KEY (reviewer_id) REFERENCES public.users(id);


--
-- Name: indicator_realizations indicator_realizations_implementation_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.indicator_realizations
    ADD CONSTRAINT indicator_realizations_implementation_id_fkey FOREIGN KEY (implementation_id) REFERENCES public.implementations(id);


--
-- Name: indicator_realizations indicator_realizations_indicator_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.indicator_realizations
    ADD CONSTRAINT indicator_realizations_indicator_id_fkey FOREIGN KEY (indicator_id) REFERENCES public.standard_indicators(id);


--
-- Name: notifications notifications_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: organizational_units organizational_units_faculty_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organizational_units
    ADD CONSTRAINT organizational_units_faculty_id_fkey FOREIGN KEY (faculty_id) REFERENCES public.faculties(id);


--
-- Name: organizational_units organizational_units_parent_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organizational_units
    ADD CONSTRAINT organizational_units_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES public.organizational_units(id);


--
-- Name: quality_standards quality_standards_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quality_standards
    ADD CONSTRAINT quality_standards_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: quality_standards quality_standards_responsible_unit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quality_standards
    ADD CONSTRAINT quality_standards_responsible_unit_id_fkey FOREIGN KEY (responsible_unit_id) REFERENCES public.organizational_units(id);


--
-- Name: role_permissions role_permissions_permission_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT role_permissions_permission_id_fkey FOREIGN KEY (permission_id) REFERENCES public.permissions(id) ON DELETE CASCADE;


--
-- Name: role_permissions role_permissions_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT role_permissions_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.roles(id) ON DELETE CASCADE;


--
-- Name: rtms rtms_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rtms
    ADD CONSTRAINT rtms_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: rtms rtms_period_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rtms
    ADD CONSTRAINT rtms_period_id_fkey FOREIGN KEY (period_id) REFERENCES public.periods(id);


--
-- Name: standard_indicators standard_indicators_standard_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.standard_indicators
    ADD CONSTRAINT standard_indicators_standard_id_fkey FOREIGN KEY (standard_id) REFERENCES public.quality_standards(id);


--
-- Name: standard_targets standard_targets_indicator_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.standard_targets
    ADD CONSTRAINT standard_targets_indicator_id_fkey FOREIGN KEY (indicator_id) REFERENCES public.standard_indicators(id);


--
-- Name: standard_targets standard_targets_period_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.standard_targets
    ADD CONSTRAINT standard_targets_period_id_fkey FOREIGN KEY (period_id) REFERENCES public.periods(id);


--
-- Name: standard_targets standard_targets_unit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.standard_targets
    ADD CONSTRAINT standard_targets_unit_id_fkey FOREIGN KEY (unit_id) REFERENCES public.organizational_units(id);


--
-- Name: standard_versions standard_versions_approved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.standard_versions
    ADD CONSTRAINT standard_versions_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES public.users(id);


--
-- Name: standard_versions standard_versions_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.standard_versions
    ADD CONSTRAINT standard_versions_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: standard_versions standard_versions_standard_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.standard_versions
    ADD CONSTRAINT standard_versions_standard_id_fkey FOREIGN KEY (standard_id) REFERENCES public.quality_standards(id);


--
-- Name: study_programs study_programs_faculty_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.study_programs
    ADD CONSTRAINT study_programs_faculty_id_fkey FOREIGN KEY (faculty_id) REFERENCES public.faculties(id);


--
-- Name: user_roles user_roles_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.roles(id) ON DELETE CASCADE;


--
-- Name: user_roles user_roles_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: users users_program_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_program_id_fkey FOREIGN KEY (program_id) REFERENCES public.study_programs(id);


--
-- Name: users users_unit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_unit_id_fkey FOREIGN KEY (unit_id) REFERENCES public.organizational_units(id);


CREATE TABLE public.schema_migrations (
    version character varying(3) PRIMARY KEY CHECK (version ~ '^[0-9]{3}$'),
    filename text NOT NULL UNIQUE,
    checksum character(64) NOT NULL CHECK (checksum ~ '^[a-f0-9]{64}$'),
    applied_at timestamp with time zone NOT NULL DEFAULT now()
);


--
-- PostgreSQL database dump complete
--

