    -- ============================================================
    -- PSICOMANAGER - Script COMPLETO e ATUALIZADO
    -- Compativel com Supabase (Cole no SQL Editor do Supabase)
    -- Execute este script INTEIRO para recriar todas as tabelas
    -- ============================================================

    -- -------------------------------------------------------
    -- 0. LIMPEZA (drop na ordem correta por dependencias)
    -- -------------------------------------------------------
    DROP TABLE IF EXISTS audit_logs          CASCADE;
    DROP TABLE IF EXISTS tasks               CASCADE;
    DROP TABLE IF EXISTS documents           CASCADE;
    DROP TABLE IF EXISTS patient_plans       CASCADE;
    DROP TABLE IF EXISTS room_bookings       CASCADE;
    DROP TABLE IF EXISTS reminders           CASCADE;
    DROP TABLE IF EXISTS transactions        CASCADE;
    DROP TABLE IF EXISTS clinical_evolutions CASCADE;
    DROP TABLE IF EXISTS evolutions          CASCADE;
    DROP TABLE IF EXISTS appointments        CASCADE;
    DROP TABLE IF EXISTS patients            CASCADE;
    DROP TABLE IF EXISTS psychologists       CASCADE;
    DROP TABLE IF EXISTS convenios           CASCADE;
    DROP TABLE IF EXISTS rooms               CASCADE;
    DROP TABLE IF EXISTS users               CASCADE;

    DROP TYPE IF EXISTS user_role            CASCADE;
    DROP TYPE IF EXISTS appointment_status   CASCADE;
    DROP TYPE IF EXISTS transaction_type     CASCADE;

    -- -------------------------------------------------------
    -- 1. TIPOS PERSONALIZADOS (ENUMs)
    -- -------------------------------------------------------
    CREATE TYPE user_role          AS ENUM ('ADMIN', 'PSYCHOLOGIST', 'PATIENT');
    CREATE TYPE appointment_status AS ENUM ('PENDING', 'CONFIRMED', 'CANCELLED');
    CREATE TYPE transaction_type   AS ENUM ('INCOME', 'EXPENSE');

    -- -------------------------------------------------------
    -- 2. TABELA: users
    -- Armazena credenciais de autenticacao e papeis de acesso
    -- -------------------------------------------------------
    CREATE TABLE users (
        id            UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
        name          VARCHAR(150)  NOT NULL,
        email         VARCHAR(200)  NOT NULL UNIQUE,
        password_hash VARCHAR(255)  NOT NULL,
        role          user_role     NOT NULL DEFAULT 'PSYCHOLOGIST',
        google_refresh_token TEXT,
        active        BOOLEAN       NOT NULL DEFAULT TRUE,
        created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
        updated_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW()
    );

    -- -------------------------------------------------------
    -- 3. TABELA: patients
    -- Pacientes da clinica (independente de users)
    -- Cadastro direto pelo sistema, sem precisar criar user
    -- -------------------------------------------------------
    CREATE TABLE patients (
        id          UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
        name        VARCHAR(150)  NOT NULL,
        email       VARCHAR(200),
        phone       VARCHAR(20),
        cpf         VARCHAR(20),
        address     TEXT,
        birth_date  DATE          NOT NULL,
        anamnesis   TEXT,
        convenio_id UUID,
        active      BOOLEAN       NOT NULL DEFAULT TRUE,
        created_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
        updated_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW()
    );

    -- -------------------------------------------------------
    -- 4. TABELA: convenios (Convenios e operadoras de saude)
    -- -------------------------------------------------------
    CREATE TABLE convenios (
        id                  UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
        name                VARCHAR(150)  NOT NULL,
        copay_percent       NUMERIC(5,2)  DEFAULT 0.00,
        reimbursement_rate  NUMERIC(10,2) NOT NULL DEFAULT 0.00,
        rules               TEXT,
        active              BOOLEAN       NOT NULL DEFAULT TRUE,
        created_at          TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
        updated_at          TIMESTAMPTZ   NOT NULL DEFAULT NOW()
    );

    -- FK patients -> convenios (adicionada depois para evitar dependencia circular)
    ALTER TABLE patients ADD CONSTRAINT fk_patients_convenio
        FOREIGN KEY (convenio_id) REFERENCES convenios(id) ON DELETE SET NULL;

    -- -------------------------------------------------------
    -- 5. TABELA: rooms (Salas de atendimento)
    -- -------------------------------------------------------
    CREATE TABLE rooms (
        id          UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
        name        VARCHAR(100)  NOT NULL,
        description TEXT,
        color       VARCHAR(20)   DEFAULT '#8b5cf6',
        capacity    INTEGER       DEFAULT 1,
        active      BOOLEAN       NOT NULL DEFAULT TRUE,
        created_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
        updated_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW()
    );

    -- -------------------------------------------------------
    -- 6. TABELA: appointments (Agendamentos de sessoes)
    -- patient_id -> patients, psychologist_id -> users (role PSYCHOLOGIST)
    -- -------------------------------------------------------
    CREATE TABLE appointments (
        id               UUID               PRIMARY KEY DEFAULT gen_random_uuid(),
        patient_id       UUID               NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
        psychologist_id  UUID               NOT NULL REFERENCES users(id)    ON DELETE CASCADE,
        room_id          UUID               REFERENCES rooms(id) ON DELETE SET NULL,
        date_time        TIMESTAMPTZ        NOT NULL,
        duration_minutes INTEGER            NOT NULL DEFAULT 50,
        status           appointment_status NOT NULL DEFAULT 'PENDING',
        google_event_id  VARCHAR(255),
        notes            TEXT,
        created_at       TIMESTAMPTZ        NOT NULL DEFAULT NOW(),
        updated_at       TIMESTAMPTZ        NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_appt_psych_dt ON appointments(psychologist_id, date_time);
    CREATE INDEX idx_appt_pat_dt   ON appointments(patient_id,      date_time);

    -- -------------------------------------------------------
    -- 7. TABELA: clinical_evolutions
    -- Evolucoes clinicas por sessao (N:1 com patients)
    -- -------------------------------------------------------
    CREATE TABLE clinical_evolutions (
        id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
        patient_id   UUID        NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
        created_by   UUID        REFERENCES users(id) ON DELETE SET NULL,
        title        VARCHAR(200) NOT NULL,
        content      TEXT        NOT NULL,
        session_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_evol_patient ON clinical_evolutions(patient_id, session_date DESC);

    -- -------------------------------------------------------
    -- 8. TABELA: transactions (Fluxo de caixa financeiro)
    -- -------------------------------------------------------
    CREATE TABLE transactions (
        id               UUID             PRIMARY KEY DEFAULT gen_random_uuid(),
        appointment_id   UUID             REFERENCES appointments(id) ON DELETE SET NULL,
        description      VARCHAR(255)     NOT NULL,
        amount           NUMERIC(10, 2)   NOT NULL,
        type             transaction_type NOT NULL DEFAULT 'INCOME',
        payment_method   VARCHAR(50)      DEFAULT 'PIX',
        category         VARCHAR(100),
        date             TIMESTAMPTZ      NOT NULL DEFAULT NOW(),
        created_at       TIMESTAMPTZ      NOT NULL DEFAULT NOW()
    );

    -- -------------------------------------------------------
    -- 9. TABELA: room_bookings (Reservas de salas)
    -- -------------------------------------------------------
    CREATE TABLE room_bookings (
        id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
        room_id        UUID        NOT NULL REFERENCES rooms(id)        ON DELETE CASCADE,
        appointment_id UUID        REFERENCES appointments(id)          ON DELETE CASCADE,
        psychologist_id UUID       REFERENCES users(id)                 ON DELETE SET NULL,
        start_time     TIMESTAMPTZ NOT NULL,
        end_time       TIMESTAMPTZ NOT NULL,
        notes          TEXT,
        created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    -- -------------------------------------------------------
    -- 10. TABELA: reminders (Lembretes automaticos D-1)
    -- -------------------------------------------------------
    CREATE TABLE reminders (
        id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
        appointment_id UUID        NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
        type           VARCHAR(50) NOT NULL DEFAULT 'EMAIL',
        status         VARCHAR(20) NOT NULL DEFAULT 'PENDING',
        message        TEXT,
        sent_at        TIMESTAMPTZ,
        created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    -- -------------------------------------------------------
    -- 11. TABELA: patient_plans (Pacotes de sessoes)
    -- -------------------------------------------------------
    CREATE TABLE patient_plans (
        id               UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
        patient_id       UUID          NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
        name             VARCHAR(150)  NOT NULL,
        total_sessions   INTEGER       NOT NULL DEFAULT 10,
        used_sessions    INTEGER       NOT NULL DEFAULT 0,
        discount_percent NUMERIC(5,2)  DEFAULT 0.00,
        price            NUMERIC(10,2) NOT NULL,
        status           VARCHAR(20)   NOT NULL DEFAULT 'ACTIVE',
        created_at       TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
        updated_at       TIMESTAMPTZ   NOT NULL DEFAULT NOW()
    );

    -- -------------------------------------------------------
    -- 12. TABELA: documents (Laudos, contratos, recibos)
    -- -------------------------------------------------------
    CREATE TABLE documents (
        id          UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
        patient_id  UUID          REFERENCES patients(id) ON DELETE CASCADE,
        created_by  UUID          REFERENCES users(id)    ON DELETE SET NULL,
        type        VARCHAR(50)   NOT NULL,
        title       VARCHAR(200)  NOT NULL,
        content     TEXT          NOT NULL,
        is_template BOOLEAN       NOT NULL DEFAULT FALSE,
        created_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
        updated_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW()
    );

    -- -------------------------------------------------------
    -- 13. TABELA: tasks (Kanban de tarefas administrativas)
    -- -------------------------------------------------------
    CREATE TABLE tasks (
        id          UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
        assigned_to UUID          REFERENCES users(id)    ON DELETE SET NULL,
        patient_id  UUID          REFERENCES patients(id) ON DELETE CASCADE,
        title       VARCHAR(200)  NOT NULL,
        description TEXT,
        status      VARCHAR(20)   NOT NULL DEFAULT 'TODO',
        due_date    TIMESTAMPTZ,
        created_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
        updated_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW()
    );

    -- -------------------------------------------------------
    -- 14. TABELA: audit_logs (Logs de auditoria e seguranca)
    -- -------------------------------------------------------
    CREATE TABLE audit_logs (
        id         UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id    UUID          REFERENCES users(id) ON DELETE SET NULL,
        action     VARCHAR(100)  NOT NULL,
        details    TEXT,
        ip_address VARCHAR(45),
        created_at TIMESTAMPTZ   NOT NULL DEFAULT NOW()
    );

    -- -------------------------------------------------------
    -- 15. TRIGGERS: atualiza updated_at automaticamente
    -- -------------------------------------------------------
    CREATE OR REPLACE FUNCTION trigger_set_updated_at()
    RETURNS TRIGGER AS $$
    BEGIN
        NEW.updated_at = NOW();
        RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER trg_updated_users
        BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
    CREATE TRIGGER trg_updated_patients
        BEFORE UPDATE ON patients FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
    CREATE TRIGGER trg_updated_appointments
        BEFORE UPDATE ON appointments FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
    CREATE TRIGGER trg_updated_clinical_evolutions
        BEFORE UPDATE ON clinical_evolutions FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
    CREATE TRIGGER trg_updated_rooms
        BEFORE UPDATE ON rooms FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
    CREATE TRIGGER trg_updated_room_bookings
        BEFORE UPDATE ON room_bookings FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
    CREATE TRIGGER trg_updated_convenios
        BEFORE UPDATE ON convenios FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
    CREATE TRIGGER trg_updated_patient_plans
        BEFORE UPDATE ON patient_plans FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
    CREATE TRIGGER trg_updated_documents
        BEFORE UPDATE ON documents FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
    CREATE TRIGGER trg_updated_tasks
        BEFORE UPDATE ON tasks FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

    -- -------------------------------------------------------
    -- 16. SEED: Dados de exemplo para demonstracao
    -- Senha de todos os usuarios: 123456 (hash bcrypt rounds=10)
    -- -------------------------------------------------------
    -- Hash gerado com: bcrypt.hash('123456', 10)
    -- Use este hash: $2b$10$YourHashHere
    -- Para gerar um novo hash, rode no Node.js:
    --   require('bcryptjs').hashSync('123456', 10)
    -- O hash abaixo e valido para a senha "123456":

    INSERT INTO users (id, name, email, password_hash, role, active) VALUES
    ('00000000-0000-0000-0001-000000000001', 'Admin Sistema',     'admin@psicomanager.com',  '$2a$10$fdHC/T.fh8HD.R8UT6mcWONMG2JHgcARBfo33qcfOL6IvQ/JWfLam', 'ADMIN',        true),
    ('00000000-0000-0000-0002-000000000002', 'Dra. Ana Silva',    'ana@psicomanager.com',    '$2a$10$fdHC/T.fh8HD.R8UT6mcWONMG2JHgcARBfo33qcfOL6IvQ/JWfLam', 'PSYCHOLOGIST', true),
    ('00000000-0000-0000-0003-000000000003', 'Dr. Marcos Souza',  'marcos@psicomanager.com', '$2a$10$fdHC/T.fh8HD.R8UT6mcWONMG2JHgcARBfo33qcfOL6IvQ/JWfLam', 'PSYCHOLOGIST', true),
    ('00000000-0000-0000-0004-000000000004', 'Dra. Patricia Lima', 'patricia@psicomanager.com','$2a$10$fdHC/T.fh8HD.R8UT6mcWONMG2JHgcARBfo33qcfOL6IvQ/JWfLam', 'PSYCHOLOGIST', true);

    -- Salas
    INSERT INTO rooms (id, name, description, color, capacity) VALUES
    ('00000000-0000-0000-0011-000000000001', 'Sala Azul',    'Sala infantil e familiar',     '#3b82f6', 4),
    ('00000000-0000-0000-0011-000000000002', 'Sala Verde',   'Sala para terapia de casal',   '#10b981', 2),
    ('00000000-0000-0000-0011-000000000003', 'Sala Violeta', 'Sala individual principal',    '#8b5cf6', 1),
    ('00000000-0000-0000-0011-000000000004', 'Sala Cinza',   'Sala de reunioes',             '#6b7280', 6);

    -- Convenios
    INSERT INTO convenios (id, name, copay_percent, reimbursement_rate, rules) VALUES
    ('00000000-0000-0000-0012-000000000001', 'Unimed Nacional', 30.00,  80.00,  'Requer autorizacao previa apos 10 sessoes'),
    ('00000000-0000-0000-0012-000000000002', 'Amil Saude',       0.00, 110.00,  'Reembolso integral, limite 20 sessoes anuais'),
    ('00000000-0000-0000-0012-000000000003', 'Particular',       0.00,    0.00,  'Pagamento direto sem convenio');

    -- Pacientes (sem dependencia de users - cadastro direto)
    INSERT INTO patients (id, name, email, phone, cpf, birth_date, anamnesis, convenio_id, active) VALUES
    ('00000000-0000-0000-0021-000000000001', 'Mariana Oliveira', 'mariana@email.com',  '(11) 99999-0001', '123.456.789-00', '1995-03-15', 'Paciente relata ansiedade generalizada e dificuldade de socializacao desde a adolescencia. Historico familiar de transtornos de ansiedade. Busca terapia cognitivo-comportamental.', '00000000-0000-0000-0012-000000000001', true),
    ('00000000-0000-0000-0021-000000000002', 'Bruno Henrique',   'bruno@email.com',    '(11) 99999-0002', '987.654.321-00', '1988-07-22', 'Paciente busca terapia de casal. Relata conflitos comunicacionais com a parceira. Sem historico de tratamento psicologico anterior.',                                          NULL, true),
    ('00000000-0000-0000-0021-000000000003', 'Carla Mendes',     'carla@email.com',    '(11) 98888-0003', NULL,             '2000-11-08', 'Transtorno de ansiedade social. Primeira consulta psicologica.', '00000000-0000-0000-0012-000000000002', true);

    -- Agendamentos
    INSERT INTO appointments (id, patient_id, psychologist_id, room_id, date_time, duration_minutes, status, notes) VALUES
    ('00000000-0000-0000-0031-000000000001', '00000000-0000-0000-0021-000000000001', '00000000-0000-0000-0002-000000000002', '00000000-0000-0000-0011-000000000003', NOW() + INTERVAL '1 day 14 hours',           50, 'CONFIRMED', 'Sessao semanal de acompanhamento.'),
    ('00000000-0000-0000-0031-000000000002', '00000000-0000-0000-0021-000000000002', '00000000-0000-0000-0003-000000000003', '00000000-0000-0000-0011-000000000002', NOW() + INTERVAL '1 day 15 hours 30 minutes', 50, 'CONFIRMED', 'Terapia de casal - segunda sessao.'),
    ('00000000-0000-0000-0031-000000000003', '00000000-0000-0000-0021-000000000001', '00000000-0000-0000-0002-000000000002', NULL,                                   NOW() + INTERVAL '3 days 10 hours',           50, 'PENDING',   NULL),
    ('00000000-0000-0000-0031-000000000004', '00000000-0000-0000-0021-000000000003', '00000000-0000-0000-0004-000000000004', '00000000-0000-0000-0011-000000000001', NOW() + INTERVAL '2 days 9 hours',            50, 'PENDING',   'Primeira sessao de avaliacao.');

    -- Evolucoes clinicas
    INSERT INTO clinical_evolutions (patient_id, created_by, title, content, session_date) VALUES
    ('00000000-0000-0000-0021-000000000001', '00000000-0000-0000-0002-000000000002', 'Sessao de Acolhimento',       'Primeiro contato. Paciente demonstrou-se receptiva, relatando ansiedade severa no ambiente profissional e crises de panico esporadicas. Foi acordado plano terapeutico baseado em reestruturacao cognitiva.',           NOW() - INTERVAL '14 days'),
    ('00000000-0000-0000-0021-000000000001', '00000000-0000-0000-0002-000000000002', 'Sessao 2 - Mapeamento',       'Realizada identificacao de pensamentos automaticos disfuncionais relacionados a cobranca por performance. Paciente realizou os registros diarios propostos na sessao anterior com boa adesao.',                         NOW() - INTERVAL '7 days'),
    ('00000000-0000-0000-0021-000000000002', '00000000-0000-0000-0003-000000000003', 'Sessao Inicial - Casal',      'Avaliacao inicial do casal. Identificados padroes de comunicacao defensiva e passivo-agressiva. Proposto exercicio de escuta ativa para a semana.',                                                                  NOW() - INTERVAL '5 days');

    -- Transacoes financeiras
    INSERT INTO transactions (description, amount, type, payment_method, category, date) VALUES
    ('Sessao individual - Mariana Oliveira',  250.00, 'INCOME',  'PIX',            'Sessao',   NOW() - INTERVAL '5 days'),
    ('Sessao individual - Mariana Oliveira',  250.00, 'INCOME',  'PIX',            'Sessao',   NOW() - INTERVAL '12 days'),
    ('Sessao de casal - Bruno Henrique',      320.00, 'INCOME',  'CREDITO',        'Sessao',   NOW() - INTERVAL '3 days'),
    ('Sessao individual - Mariana Oliveira',  250.00, 'INCOME',  'PIX',            'Sessao',   NOW() - INTERVAL '19 days'),
    ('Sessao de casal - Bruno Henrique',      320.00, 'INCOME',  'CREDITO',        'Sessao',   NOW() - INTERVAL '10 days'),
    ('Aluguel da sala clinica - Junho',      1800.00, 'EXPENSE', 'TRANSFERENCIA',  'Aluguel',  NOW() - INTERVAL '1 day'),
    ('Material de escritorio',                 85.00, 'EXPENSE', 'DEBITO',         'Insumos',  NOW() - INTERVAL '8 days'),
    ('Assinatura sistema ERP',                129.90, 'EXPENSE', 'CARTAO',         'Software', NOW() - INTERVAL '15 days');

    -- Planos de pacientes
    INSERT INTO patient_plans (patient_id, name, total_sessions, used_sessions, discount_percent, price, status) VALUES
    ('00000000-0000-0000-0021-000000000001', 'Pacote Ansiedade 10 Sessoes',  10, 3, 10.00, 2250.00, 'ACTIVE'),
    ('00000000-0000-0000-0021-000000000002', 'Terapia de Casal 5 Sessoes',    5, 1,  5.00, 1520.00, 'ACTIVE');

    -- Tarefas Kanban
    INSERT INTO tasks (assigned_to, patient_id, title, description, status, due_date) VALUES
    ('00000000-0000-0000-0002-000000000002', '00000000-0000-0000-0021-000000000001', 'Enviar formulario BAI (ansiedade)',       'Paciente deve responder antes da proxima consulta.',           'TODO',        NOW() + INTERVAL '2 days'),
    ('00000000-0000-0000-0002-000000000002', '00000000-0000-0000-0021-000000000002', 'Preparar anamnese detalhada do casal',    'Focar nos relatos de comunicacao.',                           'IN_PROGRESS', NOW() + INTERVAL '1 day'),
    ('00000000-0000-0000-0001-000000000001', NULL,                                  'Renovar alvara da clinica',               'Vencimento em 30 dias. Contatar prefeitura.',                 'TODO',        NOW() + INTERVAL '30 days'),
    ('00000000-0000-0000-0003-000000000003', '00000000-0000-0000-0021-000000000002', 'Enviar relatorio para convenio Amil',    'Enviar relatorio mensal de sessoes realizadas.',              'DONE',        NOW() - INTERVAL '2 days');

    -- Audit logs iniciais
    INSERT INTO audit_logs (user_id, action, details, ip_address) VALUES
    ('00000000-0000-0000-0001-000000000001', 'LOGIN',                  'Primeiro acesso ao sistema',              '127.0.0.1'),
    ('00000000-0000-0000-0002-000000000002', 'ACCESS_CLINICAL_RECORD', 'Prontuario de Mariana Oliveira acessado', '127.0.0.1'),
    ('00000000-0000-0000-0001-000000000001', 'CREATE_PATIENT',         'Paciente Carla Mendes cadastrada',        '127.0.0.1');
