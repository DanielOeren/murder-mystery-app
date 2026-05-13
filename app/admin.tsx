import React, { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { supabase } from '../src/lib/supabase';

const DEFAULT_GAME_ID = '00000000-0000-0000-0000-000000000001';
const KNOWN_MINIGAMES = [
  { key: 'radio', title: 'Radio Morse', qrTokens: ['MM-GAME-RADIO', 'MM-CLUE-RADIO-MESSAGE'], description: 'Old radio receiver that plays Morse audio when tuned.' },
  { key: 'vhs', title: 'VHS cassette', qrTokens: ['MM-GAME-VHS'], description: 'Tangled cassette minigame that plays a phone-call audio file when fixed.' },
];

type TokenRow = { token: string; active: boolean; kind: string };
type ContentRow = { title: string; summary: string; pdf_path: string | null; gif_path: string | null; png_path: string | null };
type ClueRow = { id: string; game_id: string; clue_key: string; box_label: string; sort_order: number; clue_contents?: ContentRow[] | ContentRow | null; qr_tokens?: TokenRow[] | null };
type TeamRow = { id: string; game_id: string; name: string; join_code: string; qr_tokens?: TokenRow[] | null };
type AdminResult = { clues: ClueRow[]; teams: TeamRow[] };
type ResetResult = { teamMembersCleared?: number; clueUnlocksCleared?: number; minigamesCleared?: number };
type AdminResponse = { ok: true; result: AdminResult | { id: string } | ResetResult } | { error: string };

type ClueForm = { id: string; gameId: string; title: string; summary: string; boxLabel: string; clueKey: string; sortOrder: string; qrToken: string; active: boolean };
type TeamForm = { id: string; gameId: string; name: string; joinCode: string; qrToken: string; active: boolean };

function emptyClue(): ClueForm {
  return { id: '', gameId: DEFAULT_GAME_ID, title: '', summary: '', boxLabel: '', clueKey: '', sortOrder: '1', qrToken: '', active: true };
}
function emptyTeam(): TeamForm {
  return { id: '', gameId: DEFAULT_GAME_ID, name: '', joinCode: '', qrToken: '', active: true };
}
function contentOf(clue: ClueRow): ContentRow | null {
  if (!clue.clue_contents) return null;
  return Array.isArray(clue.clue_contents) ? clue.clue_contents[0] ?? null : clue.clue_contents;
}
function directToken(clue: ClueRow) {
  return clue.qr_tokens?.find((t) => t.kind === 'DIRECT_CLUE') ?? clue.qr_tokens?.[0] ?? null;
}
function teamToken(team: TeamRow) {
  return team.qr_tokens?.find((t) => t.kind === 'TEAM_JOIN') ?? team.qr_tokens?.[0] ?? null;
}
function slugify(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'new-item';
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
  const [status, setStatus] = useState('Enter admin password and load admin data.');
  const [loading, setLoading] = useState(false);
  const [clues, setClues] = useState<ClueRow[]>([]);
  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [clueForm, setClueForm] = useState<ClueForm>(emptyClue());
  const [teamForm, setTeamForm] = useState<TeamForm>(emptyTeam());
  const [pdfName, setPdfName] = useState('');
  const [pdfBase64, setPdfBase64] = useState('');
  const [gifName, setGifName] = useState('');
  const [gifBase64, setGifBase64] = useState('');
  const [pngName, setPngName] = useState('');
  const [pngBase64, setPngBase64] = useState('');

  const normalClues = useMemo(() => clues.filter((c) => c.clue_key !== 'radio-message').sort((a, b) => a.sort_order - b.sort_order), [clues]);

  async function adminCall(action: string, payload: Record<string, unknown> = {}) {
    if (!adminPassword.trim()) {
      setStatus('Enter the admin password first.');
      return null;
    }
    setLoading(true);
    setStatus('Working...');
    const { data, error } = await supabase.functions.invoke<AdminResponse>('admin-manage', { body: { adminPassword, action, payload } });
    setLoading(false);
    if (error) {
      console.error(error);
      setStatus('Admin request failed. Press Load admin data and try again. Check for duplicate QR tokens, missing fields, or whether admin-manage has been redeployed.');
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

  async function loadData() {
    const result = await adminCall('list');
    if (!result || !('clues' in result)) return;
    setClues(result.clues ?? []);
    setTeams(result.teams ?? []);
    setStatus('Admin data loaded.');
  }

  async function resetAllTeamProgress() {
    const confirmed = Platform.OS === 'web'
      ? window.confirm('Clear ALL team members, unlocked clues, and unlocked minigames? This keeps teams, clues, QR codes and media files, but all players must rejoin teams and unlock clues again.')
      : true;

    if (!confirmed) return;

    const result = await adminCall('reset_all_team_progress');
    if (!result) return;

    if ('teamMembersCleared' in result || 'clueUnlocksCleared' in result || 'minigamesCleared' in result) {
      setStatus(
        `Cleared progress. Team members: ${result.teamMembersCleared ?? 0}, clue unlocks: ${result.clueUnlocksCleared ?? 0}, minigames: ${result.minigamesCleared ?? 0}.`
      );
    }

    await loadData();
  }

  function editClue(clue: ClueRow) {
    const content = contentOf(clue);
    const token = directToken(clue);
    setClueForm({ id: clue.id, gameId: clue.game_id, title: content?.title ?? '', summary: content?.summary ?? '', boxLabel: clue.box_label, clueKey: clue.clue_key, sortOrder: String(clue.sort_order), qrToken: token?.token ?? '', active: token?.active ?? true });
    setPdfName('');
    setPdfBase64('');
    setGifName('');
    setGifBase64('');
    setPngName('');
    setPngBase64('');
    setStatus(`Editing ${clue.boxLabel}.`);
  }

  function editTeam(team: TeamRow) {
    const token = teamToken(team);
    setTeamForm({ id: team.id, gameId: team.game_id, name: team.name, joinCode: team.join_code, qrToken: token?.token ?? '', active: token?.active ?? true });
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
      gifName: gifName || undefined,
      gifBase64: gifBase64 || undefined,
      pngName: pngName || undefined,
      pngBase64: pngBase64 || undefined,
    };
    const result = await adminCall(clueForm.id ? 'update_clue' : 'create_clue', payload);
    if (!result) return;
    setClueForm(emptyClue());
    setPdfName('');
    setPdfBase64('');
    setGifName('');
    setGifBase64('');
    setPngName('');
    setPngBase64('');
    await loadData();
  }

  async function saveTeam() {
    const payload = { id: teamForm.id || undefined, gameId: teamForm.gameId || DEFAULT_GAME_ID, name: teamForm.name, joinCode: teamForm.joinCode || slugify(teamForm.name).toUpperCase(), qrToken: teamForm.qrToken || `MM-TEAM-${slugify(teamForm.name).toUpperCase()}`, active: teamForm.active };
    const result = await adminCall(teamForm.id ? 'update_team' : 'create_team', payload);
    if (!result) return;
    setTeamForm(emptyTeam());
    await loadData();
  }

  async function removeClue(id: string, title: string) {
    const ok = Platform.OS === 'web' ? window.confirm(`Delete clue "${title}"?`) : true;
    if (!ok) return;
    const result = await adminCall('delete_clue', { id });
    if (!result) return;
    if (clueForm.id === id) setClueForm(emptyClue());
    await loadData();
  }

  async function removeTeam(id: string, name: string) {
    const ok = Platform.OS === 'web' ? window.confirm(`Delete team "${name}"?`) : true;
    if (!ok) return;
    const result = await adminCall('delete_team', { id });
    if (!result) return;
    if (teamForm.id === id) setTeamForm(emptyTeam());
    await loadData();
  }

  async function onPdfChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf') {
      setStatus('Choose a PDF file.');
      return;
    }
    setPdfName(file.name);
    setPdfBase64(await fileToBase64(file));
    setStatus(`Selected PDF: ${file.name}`);
  }

  async function onGifChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.type !== 'image/gif') {
      setStatus('Choose a GIF file.');
      return;
    }
    setGifName(file.name);
    setGifBase64(await fileToBase64(file));
    setStatus(`Selected GIF: ${file.name}`);
  }

  async function onPngChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.type !== 'image/png') {
      setStatus('Choose a PNG file.');
      return;
    }
    setPngName(file.name);
    setPngBase64(await fileToBase64(file));
    setStatus(`Selected PNG: ${file.name}`);
  }

  const pdfInput = Platform.OS === 'web'
    ? React.createElement('input', { type: 'file', accept: 'application/pdf', onChange: onPdfChange, style: { borderWidth: 1, borderColor: '#d4d4d8', borderStyle: 'solid', borderRadius: 8, padding: 12, backgroundColor: 'white' } })
    : null;

  const gifInput = Platform.OS === 'web'
    ? React.createElement('input', { type: 'file', accept: 'image/gif', onChange: onGifChange, style: { borderWidth: 1, borderColor: '#d4d4d8', borderStyle: 'solid', borderRadius: 8, padding: 12, backgroundColor: 'white' } })
    : null;

  const pngInput = Platform.OS === 'web'
    ? React.createElement('input', { type: 'file', accept: 'image/png', onChange: onPngChange, style: { borderWidth: 1, borderColor: '#d4d4d8', borderStyle: 'solid', borderRadius: 8, padding: 12, backgroundColor: 'white' } })
    : null;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Admin</Text>
      <Text style={styles.text}>Manage regular clues, PNG/GIF/PDF media, teams and minigame QR codes.</Text>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Admin access</Text>
        <TextInput style={styles.input} placeholder="Admin password" value={adminPassword} onChangeText={setAdminPassword} secureTextEntry autoCapitalize="none" />
        <Pressable style={styles.primaryButton} onPress={() => void loadData()} disabled={loading}>
          <Text style={styles.primaryButtonText}>{loading ? 'Loading...' : 'Load admin data'}</Text>
        </Pressable>
        <Text style={styles.status}>{status}</Text>
      </View>

      <View style={styles.dangerCard}>
        <Text style={styles.sectionTitle}>Reset game progress</Text>
        <Text style={styles.text}>Clears all team members, clue unlocks, and minigame unlocks. Teams, clues, QR codes, PDFs, PNGs and GIFs are kept.</Text>
        <Pressable style={styles.dangerButtonLarge} onPress={() => void resetAllTeamProgress()} disabled={loading}>
          <Text style={styles.dangerButtonText}>Clear all team progress</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Minigames</Text>
        {KNOWN_MINIGAMES.map((game) => (
          <View key={game.key} style={styles.listItem}>
            <Text style={styles.itemTitle}>{game.title}</Text>
            <Text style={styles.smallText}>Key: {game.key}</Text>
            <Text style={styles.smallText}>QR: {game.qrTokens.join(', ')}</Text>
            <Text style={styles.smallText}>{game.description}</Text>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{clueForm.id ? 'Edit clue' : 'Create clue'}</Text>
        <TextInput style={styles.input} placeholder="Title" value={clueForm.title} onChangeText={(title) => setClueForm((c) => ({ ...c, title }))} />
        <TextInput style={styles.input} placeholder="Summary / description" value={clueForm.summary} onChangeText={(summary) => setClueForm((c) => ({ ...c, summary }))} multiline />
        <TextInput style={styles.input} placeholder="Box label, e.g. Clue 8" value={clueForm.boxLabel} onChangeText={(boxLabel) => setClueForm((c) => ({ ...c, boxLabel }))} />
        <TextInput style={styles.input} placeholder="Clue key, e.g. medical-report" value={clueForm.clueKey} onChangeText={(clueKey) => setClueForm((c) => ({ ...c, clueKey }))} autoCapitalize="none" />
        <TextInput style={styles.input} placeholder="Sort order" value={clueForm.sortOrder} onChangeText={(sortOrder) => setClueForm((c) => ({ ...c, sortOrder }))} keyboardType="number-pad" />
        <TextInput style={styles.input} placeholder="QR code text, e.g. MM-CLUE-IMAGE" value={clueForm.qrToken} onChangeText={(qrToken) => setClueForm((c) => ({ ...c, qrToken }))} autoCapitalize="characters" />
        <Pressable style={styles.toggleButton} onPress={() => setClueForm((c) => ({ ...c, active: !c.active }))}><Text style={styles.toggleButtonText}>QR: {clueForm.active ? 'Active' : 'Inactive'}</Text></Pressable>
        <Text style={styles.label}>PNG upload</Text>
        {pngInput}
        {pngName ? <Text style={styles.smallText}>Selected PNG: {pngName}</Text> : null}
        <Text style={styles.label}>GIF upload</Text>
        {gifInput}
        {gifName ? <Text style={styles.smallText}>Selected GIF: {gifName}</Text> : null}
        <Text style={styles.label}>PDF upload</Text>
        {pdfInput}
        {pdfName ? <Text style={styles.smallText}>Selected PDF: {pdfName}</Text> : null}
        <Pressable style={styles.primaryButton} onPress={() => void saveClue()} disabled={loading}><Text style={styles.primaryButtonText}>{clueForm.id ? 'Update clue' : 'Create clue'}</Text></Pressable>
        <Pressable style={styles.secondaryButton} onPress={() => { setClueForm(emptyClue()); setPdfName(''); setPdfBase64(''); setGifName(''); setGifBase64(''); setPngName(''); setPngBase64(''); }}><Text style={styles.secondaryButtonText}>Clear clue form</Text></Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{teamForm.id ? 'Edit team' : 'Create team'}</Text>
        <TextInput style={styles.input} placeholder="Team name" value={teamForm.name} onChangeText={(name) => setTeamForm((t) => ({ ...t, name }))} />
        <TextInput style={styles.input} placeholder="Join code" value={teamForm.joinCode} onChangeText={(joinCode) => setTeamForm((t) => ({ ...t, joinCode }))} autoCapitalize="characters" />
        <TextInput style={styles.input} placeholder="Team QR token, e.g. MM-TEAM-KGB" value={teamForm.qrToken} onChangeText={(qrToken) => setTeamForm((t) => ({ ...t, qrToken }))} autoCapitalize="characters" />
        <Pressable style={styles.toggleButton} onPress={() => setTeamForm((t) => ({ ...t, active: !t.active }))}><Text style={styles.toggleButtonText}>QR: {teamForm.active ? 'Active' : 'Inactive'}</Text></Pressable>
        <Pressable style={styles.primaryButton} onPress={() => void saveTeam()} disabled={loading}><Text style={styles.primaryButtonText}>{teamForm.id ? 'Update team' : 'Create team'}</Text></Pressable>
        <Pressable style={styles.secondaryButton} onPress={() => setTeamForm(emptyTeam())}><Text style={styles.secondaryButtonText}>Clear team form</Text></Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Existing regular clues</Text>
        {normalClues.length === 0 ? <Text style={styles.smallText}>No regular clues exist yet.</Text> : null}
        {normalClues.map((clue) => {
          const c = contentOf(clue);
          const token = directToken(clue);
          return <View key={clue.id} style={styles.listItem}><Text style={styles.itemTitle}>{clue.box_label}: {c?.title ?? clue.clue_key}</Text><Text style={styles.smallText}>QR: {token?.token ?? 'No QR token'}</Text><Text style={styles.smallText}>PNG: {c?.png_path ? 'Attached' : 'No PNG'}</Text><Text style={styles.smallText}>GIF: {c?.gif_path ? 'Attached' : 'No GIF'}</Text><Text style={styles.smallText}>PDF: {c?.pdf_path ? 'Attached' : 'No PDF'}</Text><View style={styles.actionRow}><Pressable style={styles.secondaryButton} onPress={() => editClue(clue)}><Text style={styles.secondaryButtonText}>Edit</Text></Pressable><Pressable style={styles.dangerButton} onPress={() => void removeClue(clue.id, c?.title ?? clue.box_label)}><Text style={styles.dangerButtonText}>Delete</Text></Pressable></View></View>;
        })}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Existing teams</Text>
        {teams.length === 0 ? <Text style={styles.smallText}>No teams exist yet.</Text> : null}
        {teams.map((team) => {
          const token = teamToken(team);
          return <View key={team.id} style={styles.listItem}><Text style={styles.itemTitle}>{team.name}</Text><Text style={styles.smallText}>Join code: {team.join_code}</Text><Text style={styles.smallText}>QR: {token?.token ?? 'No QR token'}</Text><View style={styles.actionRow}><Pressable style={styles.secondaryButton} onPress={() => editTeam(team)}><Text style={styles.secondaryButtonText}>Edit</Text></Pressable><Pressable style={styles.dangerButton} onPress={() => void removeTeam(team.id, team.name)}><Text style={styles.dangerButtonText}>Delete</Text></Pressable></View></View>;
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { minHeight: '100%', padding: 24, gap: 18, backgroundColor: '#f7f4ef' },
  title: { fontSize: 34, fontWeight: '900', color: '#171717' },
  text: { fontSize: 16, lineHeight: 23, color: '#3f3f46' },
  card: { backgroundColor: 'white', borderRadius: 16, padding: 16, gap: 12 },
  dangerCard: { backgroundColor: '#fff1f1', borderRadius: 16, padding: 16, gap: 12, borderWidth: 1, borderColor: '#7f1d1d' },
  sectionTitle: { fontSize: 22, fontWeight: '900', color: '#171717' },
  label: { color: '#52525b', fontSize: 14, fontWeight: '800' },
  input: { borderWidth: 1, borderColor: '#d4d4d8', borderRadius: 8, padding: 12, fontSize: 16, backgroundColor: 'white' },
  primaryButton: { padding: 14, borderRadius: 10, backgroundColor: '#111111', alignItems: 'center' },
  primaryButtonText: { color: 'white', fontWeight: '900', fontSize: 16 },
  secondaryButton: { padding: 12, borderRadius: 10, backgroundColor: '#e5e5e5', alignItems: 'center' },
  secondaryButtonText: { color: '#111111', fontWeight: '800', fontSize: 15 },
  dangerButton: { padding: 12, borderRadius: 10, backgroundColor: '#3f1515', alignItems: 'center' },
  dangerButtonLarge: { padding: 14, borderRadius: 10, backgroundColor: '#7f1d1d', alignItems: 'center' },
  dangerButtonText: { color: 'white', fontWeight: '800', fontSize: 15 },
  toggleButton: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, backgroundColor: '#ede9dd', alignItems: 'center' },
  toggleButtonText: { color: '#111111', fontWeight: '800' },
  status: { fontSize: 15, color: '#52525b', fontWeight: '700' },
  smallText: { fontSize: 14, color: '#52525b', lineHeight: 20 },
  listItem: { borderWidth: 1, borderColor: '#e5e5e5', borderRadius: 12, padding: 12, gap: 8 },
  itemTitle: { fontSize: 17, fontWeight: '900', color: '#171717' },
  actionRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
});
