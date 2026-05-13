import React, { useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { supabase } from '../src/lib/supabase';

const DEFAULT_GAME_ID = '00000000-0000-0000-0000-000000000001';

type QrTokenRow = {
  id: string;
  token: string;
  active: boolean;
  kind: string;
};

type ClueContentRow = {
  title: string;
  summary: string;
  pdf_path: string | null;
};

type AdminClue = {
  id: string;
  game_id: string;
  clue_key: string;
  box_label: string;
  sort_order: number;
  clue_contents?: ClueContentRow[] | ClueContentRow | null;
  qr_tokens?: QrTokenRow[] | null;
};

type AdminTeam = {
  id: string;
  game_id: string;
  name: string;
  join_code: string;
  created_at: string;
  qr_tokens?: QrTokenRow[] | null;
};

type AdminListResult = {
  clues: AdminClue[];
  teams: AdminTeam[];
};

type AdminResponse =
  | {
      ok: true;
      result: AdminListResult | { id: string };
    }
  | {
      error: string;
    };

type ClueForm = {
  id: string;
  gameId: string;
  title: string;
  summary: string;
  boxLabel: string;
  clueKey: string;
  sortOrder: string;
  qrToken: string;
  active: boolean;
};

type TeamForm = {
  id: string;
  gameId: string;
  name: string;
  joinCode: string;
  qrToken: string;
  active: boolean;
};

function emptyClueForm(): ClueForm {
  return {
    id: '',
    gameId: DEFAULT_GAME_ID,
    title: '',
    summary: '',
    boxLabel: '',
    clueKey: '',
    sortOrder: '1',
    qrToken: '',
    active: true,
  };
}

function emptyTeamForm(): TeamForm {
  return {
    id: '',
    gameId: DEFAULT_GAME_ID,
    name: '',
    joinCode: '',
    qrToken: '',
    active: true,
  };
}

function getContent(clue: AdminClue): ClueContentRow | null {
  if (!clue.clue_contents) return null;
  if (Array.isArray(clue.clue_contents)) return clue.clue_contents[0] ?? null;
  return clue.clue_contents;
}

function getFirstToken(tokens?: QrTokenRow[] | null) {
  return tokens?.[0] ?? null;
}

function getDirectClueToken(clue: AdminClue) {
  return clue.qr_tokens?.find((token) => token.kind === 'DIRECT_CLUE') ?? clue.qr_tokens?.[0] ?? null;
}

function getTeamJoinToken(team: AdminTeam) {
  return team.qr_tokens?.find((token) => token.kind === 'TEAM_JOIN') ?? team.qr_tokens?.[0] ?? null;
}

function slugify(value: string) {
  return (
    value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'new-item'
  );
}

async function fileToBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      const result = String(reader.result ?? '');
      resolve(result.includes(',') ? result.split(',')[1] : result);
    };

    reader.onerror = () => reject(reader.error ?? new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

export default function AdminScreen() {
  const [adminPassword, setAdminPassword] = useState('');
  const [status, setStatus] = useState('Enter admin password and press Load admin data.');
  const [loading, setLoading] = useState(false);

  const [clues, setClues] = useState<AdminClue[]>([]);
  const [teams, setTeams] = useState<AdminTeam[]>([]);

  const [clueForm, setClueForm] = useState<ClueForm>(emptyClueForm());
  const [teamForm, setTeamForm] = useState<TeamForm>(emptyTeamForm());

  const [pdfName, setPdfName] = useState('');
  const [pdfBase64, setPdfBase64] = useState('');

  const clueMode = clueForm.id ? 'Edit clue' : 'Create clue';
  const teamMode = teamForm.id ? 'Edit team' : 'Create team';

  const sortedClues = useMemo(
    () => [...clues].sort((a, b) => a.sort_order - b.sort_order),
    [clues]
  );

  async function adminCall(action: string, payload: Record<string, unknown> = {}) {
    if (!adminPassword.trim()) {
      setStatus('Enter the admin password first.');
      return null;
    }

    setLoading(true);
    setStatus('Working...');

    const { data, error } = await supabase.functions.invoke<AdminResponse>('admin-manage', {
      body: {
        adminPassword,
        action,
        payload,
      },
    });

    setLoading(false);

    if (error) {
      console.error(error);
      setStatus('Could not contact admin function. Check that admin-manage is deployed.');
      return null;
    }

    if (!data) {
      setStatus('No response from admin function.');
      return null;
    }

    if ('error' in data) {
      setStatus(data.error);
      return null;
    }

    setStatus('Done.');
    return data.result;
  }

  async function loadAdminData() {
    const result = await adminCall('list');

    if (!result || !('clues' in result)) return;

    setClues(result.clues ?? []);
    setTeams(result.teams ?? []);
    setStatus('Admin data loaded.');
  }

  function editClue(clue: AdminClue) {
    const content = getContent(clue);
    const token = getDirectClueToken(clue);

    setClueForm({
      id: clue.id,
      gameId: clue.game_id,
      title: content?.title ?? '',
      summary: content?.summary ?? '',
      boxLabel: clue.box_label,
      clueKey: clue.clue_key,
      sortOrder: String(clue.sort_order),
      qrToken: token?.token ?? '',
      active: token?.active ?? true,
    });
    setPdfName('');
    setPdfBase64('');
    setStatus(`Editing ${clue.box_label}.`);
  }

  function editTeam(team: AdminTeam) {
    const token = getTeamJoinToken(team);

    setTeamForm({
      id: team.id,
      gameId: team.game_id,
      name: team.name,
      joinCode: team.join_code,
      qrToken: token?.token ?? '',
      active: token?.active ?? true,
    });
    setStatus(`Editing ${team.name}.`);
  }

  async function saveClue() {
    const payload = {
      id: clueForm.id || undefined,
      gameId: clueForm.gameId || DEFAULT_GAME_ID,
      title: clueForm.title,
      summary: clueForm.summary,
      boxLabel: clueForm.boxLabel || clueForm.title,
      clueKey: clueForm.clueKey || slugify(clueForm.title),
      sortOrder: Number(clueForm.sortOrder) || 1,
      qrToken: clueForm.qrToken,
      active: clueForm.active,
      pdfName: pdfName || undefined,
      pdfBase64: pdfBase64 || undefined,
    };

    const result = await adminCall(clueForm.id ? 'update_clue' : 'create_clue', payload);
    if (!result) return;

    setClueForm(emptyClueForm());
    setPdfName('');
    setPdfBase64('');
    await loadAdminData();
  }

  async function saveTeam() {
    const payload = {
      id: teamForm.id || undefined,
      gameId: teamForm.gameId || DEFAULT_GAME_ID,
      name: teamForm.name,
      joinCode: teamForm.joinCode || slugify(teamForm.name).toUpperCase(),
      qrToken: teamForm.qrToken || `MM-TEAM-${slugify(teamForm.name).toUpperCase()}`,
      active: teamForm.active,
    };

    const result = await adminCall(teamForm.id ? 'update_team' : 'create_team', payload);
    if (!result) return;

    setTeamForm(emptyTeamForm());
    await loadAdminData();
  }

  async function deleteClue(id: string, title: string) {
    const confirmed = Platform.OS === 'web'
      ? window.confirm(`Delete clue "${title}"? This also removes team unlocks for this clue.`)
      : true;

    if (!confirmed) return;

    const result = await adminCall('delete_clue', { id });
    if (!result) return;

    if (clueForm.id === id) setClueForm(emptyClueForm());
    await loadAdminData();
  }

  async function deleteTeam(id: string, name: string) {
    const confirmed = Platform.OS === 'web'
      ? window.confirm(`Delete team "${name}"? This removes team members and progress for this team.`)
      : true;

    if (!confirmed) return;

    const result = await adminCall('delete_team', { id });
    if (!result) return;

    if (teamForm.id === id) setTeamForm(emptyTeamForm());
    await loadAdminData();
  }

  async function handlePdfFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (!file) return;

    if (file.type !== 'application/pdf') {
      setStatus('Choose a PDF file.');
      return;
    }

    const base64 = await fileToBase64(file);
    setPdfName(file.name);
    setPdfBase64(base64);
    setStatus(`Selected PDF: ${file.name}`);
  }

  const pdfInput = Platform.OS === 'web'
    ? React.createElement('input', {
        type: 'file',
        accept: 'application/pdf',
        onChange: handlePdfFileChange,
        style: {
          borderWidth: 1,
          borderColor: '#d4d4d8',
          borderStyle: 'solid',
          borderRadius: 8,
          padding: 12,
          backgroundColor: 'white',
        },
      })
    : null;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Admin</Text>
      <Text style={styles.text}>
        Create, edit and delete clues and teams. This page calls the admin Edge
        Function, so it only works after `admin-manage` is deployed and the
        `ADMIN_PASSWORD` Supabase secret is configured.
      </Text>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Admin access</Text>
        <TextInput
          style={styles.input}
          placeholder="Admin password"
          value={adminPassword}
          onChangeText={setAdminPassword}
          secureTextEntry
          autoCapitalize="none"
        />
        <Pressable style={styles.primaryButton} onPress={() => void loadAdminData()} disabled={loading}>
          <Text style={styles.primaryButtonText}>{loading ? 'Loading...' : 'Load admin data'}</Text>
        </Pressable>
        <Text style={styles.status}>{status}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{clueMode}</Text>
        <TextInput style={styles.input} placeholder="Title" value={clueForm.title} onChangeText={(title) => setClueForm((c) => ({ ...c, title }))} />
        <TextInput style={styles.input} placeholder="Summary / description" value={clueForm.summary} onChangeText={(summary) => setClueForm((c) => ({ ...c, summary }))} multiline />
        <TextInput style={styles.input} placeholder="Box label, e.g. Clue 8" value={clueForm.boxLabel} onChangeText={(boxLabel) => setClueForm((c) => ({ ...c, boxLabel }))} />
        <TextInput style={styles.input} placeholder="Clue key, e.g. medical-report" value={clueForm.clueKey} onChangeText={(clueKey) => setClueForm((c) => ({ ...c, clueKey }))} autoCapitalize="none" />
        <TextInput style={styles.input} placeholder="Sort order" value={clueForm.sortOrder} onChangeText={(sortOrder) => setClueForm((c) => ({ ...c, sortOrder }))} keyboardType="number-pad" />
        <TextInput style={styles.input} placeholder="QR code text, e.g. MM-CLUE-MEDICAL" value={clueForm.qrToken} onChangeText={(qrToken) => setClueForm((c) => ({ ...c, qrToken }))} autoCapitalize="characters" />

        <View style={styles.inlineRow}>
          <Text style={styles.label}>QR active</Text>
          <Pressable style={styles.toggleButton} onPress={() => setClueForm((c) => ({ ...c, active: !c.active }))}>
            <Text style={styles.toggleButtonText}>{clueForm.active ? 'Active' : 'Inactive'}</Text>
          </Pressable>
        </View>

        <Text style={styles.label}>PDF upload</Text>
        {pdfInput}
        {Platform.OS !== 'web' ? <Text style={styles.smallText}>PDF upload is available on web.</Text> : null}
        {pdfName ? <Text style={styles.smallText}>Selected: {pdfName}</Text> : null}

        <Pressable style={styles.primaryButton} onPress={() => void saveClue()} disabled={loading}>
          <Text style={styles.primaryButtonText}>{clueForm.id ? 'Update clue' : 'Create clue'}</Text>
        </Pressable>
        <Pressable style={styles.secondaryButton} onPress={() => { setClueForm(emptyClueForm()); setPdfName(''); setPdfBase64(''); }}>
          <Text style={styles.secondaryButtonText}>Clear clue form</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{teamMode}</Text>
        <TextInput style={styles.input} placeholder="Team name" value={teamForm.name} onChangeText={(name) => setTeamForm((t) => ({ ...t, name }))} />
        <TextInput style={styles.input} placeholder="Join code" value={teamForm.joinCode} onChangeText={(joinCode) => setTeamForm((t) => ({ ...t, joinCode }))} autoCapitalize="characters" />
        <TextInput style={styles.input} placeholder="Team QR token, e.g. MM-TEAM-KGB" value={teamForm.qrToken} onChangeText={(qrToken) => setTeamForm((t) => ({ ...t, qrToken }))} autoCapitalize="characters" />

        <View style={styles.inlineRow}>
          <Text style={styles.label}>QR active</Text>
          <Pressable style={styles.toggleButton} onPress={() => setTeamForm((t) => ({ ...t, active: !t.active }))}>
            <Text style={styles.toggleButtonText}>{teamForm.active ? 'Active' : 'Inactive'}</Text>
          </Pressable>
        </View>

        <Pressable style={styles.primaryButton} onPress={() => void saveTeam()} disabled={loading}>
          <Text style={styles.primaryButtonText}>{teamForm.id ? 'Update team' : 'Create team'}</Text>
        </Pressable>
        <Pressable style={styles.secondaryButton} onPress={() => setTeamForm(emptyTeamForm())}>
          <Text style={styles.secondaryButtonText}>Clear team form</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Existing clues</Text>
        {sortedClues.map((clue) => {
          const content = getContent(clue);
          const token = getDirectClueToken(clue);
          return (
            <View key={clue.id} style={styles.listItem}>
              <Text style={styles.itemTitle}>{clue.box_label}: {content?.title ?? clue.clue_key}</Text>
              <Text style={styles.smallText}>QR: {token?.token ?? 'No QR token'}</Text>
              <Text style={styles.smallText}>PDF: {content?.pdf_path ? 'Attached' : 'No PDF'}</Text>
              <View style={styles.actionRow}>
                <Pressable style={styles.secondaryButton} onPress={() => editClue(clue)}>
                  <Text style={styles.secondaryButtonText}>Edit</Text>
                </Pressable>
                <Pressable style={styles.dangerButton} onPress={() => void deleteClue(clue.id, content?.title ?? clue.box_label)}>
                  <Text style={styles.dangerButtonText}>Delete</Text>
                </Pressable>
              </View>
            </View>
          );
        })}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Existing teams</Text>
        {teams.map((team) => {
          const token = getTeamJoinToken(team);
          return (
            <View key={team.id} style={styles.listItem}>
              <Text style={styles.itemTitle}>{team.name}</Text>
              <Text style={styles.smallText}>Join code: {team.join_code}</Text>
              <Text style={styles.smallText}>QR: {token?.token ?? 'No QR token'}</Text>
              <View style={styles.actionRow}>
                <Pressable style={styles.secondaryButton} onPress={() => editTeam(team)}>
                  <Text style={styles.secondaryButtonText}>Edit</Text>
                </Pressable>
                <Pressable style={styles.dangerButton} onPress={() => void deleteTeam(team.id, team.name)}>
                  <Text style={styles.dangerButtonText}>Delete</Text>
                </Pressable>
              </View>
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    minHeight: '100%',
    padding: 24,
    gap: 18,
    backgroundColor: '#f7f4ef',
  },
  title: {
    fontSize: 34,
    fontWeight: '900',
    color: '#171717',
  },
  text: {
    fontSize: 16,
    lineHeight: 23,
    color: '#3f3f46',
  },
  card: {
    backgroundColor: 'white',
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: '#171717',
  },
  label: {
    color: '#52525b',
    fontSize: 14,
    fontWeight: '800',
  },
  input: {
    borderWidth: 1,
    borderColor: '#d4d4d8',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    backgroundColor: 'white',
  },
  primaryButton: {
    padding: 14,
    borderRadius: 10,
    backgroundColor: '#111111',
    alignItems: 'center',
  },
  primaryButtonText: {
    color: 'white',
    fontWeight: '900',
    fontSize: 16,
  },
  secondaryButton: {
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#e5e5e5',
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: '#111111',
    fontWeight: '800',
    fontSize: 15,
  },
  dangerButton: {
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#3f1515',
    alignItems: 'center',
  },
  dangerButtonText: {
    color: 'white',
    fontWeight: '800',
    fontSize: 15,
  },
  toggleButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#ede9dd',
  },
  toggleButtonText: {
    color: '#111111',
    fontWeight: '800',
  },
  status: {
    fontSize: 15,
    color: '#52525b',
    fontWeight: '700',
  },
  smallText: {
    fontSize: 14,
    color: '#52525b',
    lineHeight: 20,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  listItem: {
    borderWidth: 1,
    borderColor: '#e5e5e5',
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  itemTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: '#171717',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
});
