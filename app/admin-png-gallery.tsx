import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { supabase } from '../src/lib/supabase';

type ClueRow = {
  id: string;
  clue_key: string;
  box_label: string;
  sort_order: number;
  clue_contents?: { title: string | null; png_path: string | null }[] | null;
};

type PngRow = {
  id: string;
  clue_id: string;
  png_path: string;
  sort_order: number;
};

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'image';
}

const fileInputStyle = {
  borderWidth: 1,
  borderColor: '#d4d4d8',
  borderStyle: 'solid',
  borderRadius: 8,
  padding: 12,
  backgroundColor: 'white',
};

export default function AdminPngGalleryScreen() {
  const [status, setStatus] = useState('Load clues, choose one clue, then select multiple PNG files.');
  const [loading, setLoading] = useState(false);
  const [clues, setClues] = useState<ClueRow[]>([]);
  const [pngRows, setPngRows] = useState<PngRow[]>([]);
  const [selectedClueId, setSelectedClueId] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);

  const selectedClue = clues.find((clue) => clue.id === selectedClueId) ?? null;
  const selectedCluePngs = useMemo(
    () => pngRows.filter((row) => row.clue_id === selectedClueId).sort((a, b) => a.sort_order - b.sort_order),
    [pngRows, selectedClueId]
  );

  useEffect(() => {
    void loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    setStatus('Loading clues and PNG gallery rows...');

    const [{ data: clueData, error: clueError }, { data: pngData, error: pngError }] = await Promise.all([
      supabase
        .from('clues')
        .select('id, clue_key, box_label, sort_order, clue_contents(title, png_path)')
        .neq('clue_key', 'radio-message')
        .order('sort_order', { ascending: true }),
      supabase
        .from('clue_pngs')
        .select('id, clue_id, png_path, sort_order')
        .order('sort_order', { ascending: true }),
    ]);

    setLoading(false);

    if (clueError) {
      console.error(clueError);
      setStatus(`Could not load clues: ${clueError.message}`);
      return;
    }

    if (pngError) {
      console.error(pngError);
      setStatus(`Could not load PNG gallery rows: ${pngError.message}`);
      return;
    }

    setClues((clueData ?? []) as ClueRow[]);
    setPngRows((pngData ?? []) as PngRow[]);

    if (!selectedClueId && clueData && clueData.length > 0) {
      setSelectedClueId(clueData[0].id);
    }

    setStatus('Ready.');
  }

  function onPngFilesChange(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);

    if (files.length === 0) return;

    const invalidFile = files.find((file) => file.type !== 'image/png');

    if (invalidFile) {
      setStatus('Choose only PNG files.');
      setSelectedFiles([]);
      return;
    }

    setSelectedFiles(files);
    setStatus(`Selected ${files.length} PNG image${files.length === 1 ? '' : 's'}.`);
  }

  async function uploadSelectedFiles() {
    if (!selectedClueId) {
      setStatus('Choose a clue first.');
      return;
    }

    if (selectedFiles.length === 0) {
      setStatus('Choose one or more PNG files first.');
      return;
    }

    setLoading(true);

    let uploadedCount = 0;
    const startingOrder = selectedCluePngs.length;

    for (const [index, file] of selectedFiles.entries()) {
      setStatus(`Uploading ${index + 1} of ${selectedFiles.length}: ${file.name}`);

      const safeName = slugify(file.name.replace(/\.png$/i, ''));
      const pngPath = `admin-staged-pngs/${selectedClueId}/${Date.now()}-${index}-${safeName}.png`;

      const { error: uploadError } = await supabase.storage
        .from('clue-pngs')
        .upload(pngPath, file, {
          contentType: 'image/png',
          upsert: false,
        });

      if (uploadError) {
        console.error(uploadError);
        setLoading(false);
        setStatus(`Upload failed for ${file.name}: ${uploadError.message}`);
        return;
      }

      const { error: attachError } = await supabase.rpc('attach_clue_png', {
        p_clue_id: selectedClueId,
        p_png_path: pngPath,
        p_sort_order: startingOrder + index,
      });

      if (attachError) {
        console.error(attachError);
        setLoading(false);
        setStatus(`Uploaded ${file.name}, but could not attach it: ${attachError.message}`);
        return;
      }

      uploadedCount += 1;
    }

    setSelectedFiles([]);
    setLoading(false);
    setStatus(`Uploaded and attached ${uploadedCount} PNG image${uploadedCount === 1 ? '' : 's'}.`);
    await loadData();
  }

  const input = React.createElement('input', {
    type: 'file',
    accept: 'image/png',
    multiple: true,
    onChange: onPngFilesChange,
    style: fileInputStyle,
  });

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>PNG Gallery Uploader</Text>
      <Text style={styles.text}>
        Add several PNG images to one clue. Players will flip through them using Previous / Next on the unlocked clue page.
      </Text>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Choose clue</Text>
        {clues.length === 0 ? <Text style={styles.smallText}>No regular clues found.</Text> : null}
        {clues.map((clue) => {
          const content = Array.isArray(clue.clue_contents) ? clue.clue_contents[0] : null;
          const selected = clue.id === selectedClueId;
          return (
            <Pressable
              key={clue.id}
              style={[styles.clueButton, selected ? styles.clueButtonSelected : null]}
              onPress={() => setSelectedClueId(clue.id)}
            >
              <Text style={styles.clueButtonText}>{clue.box_label}</Text>
              <Text style={styles.smallText}>{content?.title ?? clue.clue_key}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Upload PNGs</Text>
        <Text style={styles.smallText}>
          Selected clue: {selectedClue ? selectedClue.box_label : 'None'}
        </Text>
        {input}
        {selectedFiles.length > 0 ? (
          <Text style={styles.smallText}>
            Selected files: {selectedFiles.map((file) => file.name).join(', ')}
          </Text>
        ) : null}
        <Pressable style={styles.primaryButton} onPress={() => void uploadSelectedFiles()} disabled={loading}>
          <Text style={styles.primaryButtonText}>{loading ? 'Uploading...' : 'Upload selected PNGs to this clue'}</Text>
        </Pressable>
        <Pressable style={styles.secondaryButton} onPress={() => void loadData()} disabled={loading}>
          <Text style={styles.secondaryButtonText}>Refresh gallery rows</Text>
        </Pressable>
        <Text style={styles.status}>{status}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Current PNGs for selected clue</Text>
        {selectedCluePngs.length === 0 ? <Text style={styles.smallText}>No PNGs attached yet.</Text> : null}
        {selectedCluePngs.map((row, index) => (
          <View key={row.id} style={styles.pngRow}>
            <Text style={styles.itemTitle}>Image {index + 1}</Text>
            <Text style={styles.smallText}>{row.png_path}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { minHeight: '100%', padding: 24, gap: 18, backgroundColor: '#f7f4ef' },
  title: { fontSize: 34, fontWeight: '900', color: '#171717' },
  text: { fontSize: 16, lineHeight: 23, color: '#3f3f46' },
  card: { backgroundColor: 'white', borderRadius: 16, padding: 16, gap: 12 },
  sectionTitle: { fontSize: 22, fontWeight: '900', color: '#171717' },
  smallText: { fontSize: 14, color: '#52525b', lineHeight: 20 },
  status: { fontSize: 15, color: '#52525b', fontWeight: '700' },
  clueButton: { borderWidth: 1, borderColor: '#e5e5e5', borderRadius: 12, padding: 12, gap: 4 },
  clueButtonSelected: { borderColor: '#111111', backgroundColor: '#ede9dd' },
  clueButtonText: { fontSize: 16, fontWeight: '900', color: '#171717' },
  primaryButton: { padding: 14, borderRadius: 10, backgroundColor: '#111111', alignItems: 'center' },
  primaryButtonText: { color: 'white', fontWeight: '900', fontSize: 16 },
  secondaryButton: { padding: 12, borderRadius: 10, backgroundColor: '#e5e5e5', alignItems: 'center' },
  secondaryButtonText: { color: '#111111', fontWeight: '800', fontSize: 15 },
  pngRow: { borderWidth: 1, borderColor: '#e5e5e5', borderRadius: 12, padding: 12, gap: 6 },
  itemTitle: { fontSize: 17, fontWeight: '900', color: '#171717' },
});
