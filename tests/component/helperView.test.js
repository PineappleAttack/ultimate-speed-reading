import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { setActivePinia, createPinia } from 'pinia';
import { createRouter, createMemoryHistory } from 'vue-router';
import { i18n } from '@/i18n/index.js';
import { makeEpub } from '../helpers/epubFixture.js';
import { makePdf } from '../helpers/pdfFixture.js';
import HelperView from '@/views/HelperView.vue';
import { useHelperStore } from '@/stores/helper.js';

const body = 'Dies ist ein kurzer Beispieltext mit genug Wörtern zum Lesen und Prüfen.';
let router;

async function mountView() {
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/helper', name: 'helper', component: HelperView },
      { path: '/helper/read/:id', name: 'helper-read', component: { template: '<p>reader</p>' } },
      { path: '/privacy', component: { template: '<p />' } },
    ],
  });
  router.push('/helper');
  await router.isReady();
  const w = mount(HelperView, { global: { plugins: [i18n, router] } });
  await flushPromises();
  return w;
}
const button = (w, label) => w.findAll('button').find((b) => b.text() === label);

beforeEach(async () => {
  localStorage.clear();
  setActivePinia(createPinia());
  await useHelperStore().clearAll(); // IndexedDB outlives a test
});

describe('HelperView', () => {
  it('keeps Save disabled until the text has enough words', async () => {
    const w = await mountView();
    expect(button(w, 'Speichern und lesen').attributes('disabled')).toBeDefined();
    await w.find('textarea').setValue('zu kurz');
    expect(button(w, 'Speichern und lesen').attributes('disabled')).toBeDefined();
    await w.find('textarea').setValue(body);
    expect(button(w, 'Speichern und lesen').attributes('disabled')).toBeUndefined();
  });

  it('stores a pasted text and opens the reader', async () => {
    const w = await mountView();
    await w.find('textarea').setValue(body);
    await w.find('input[type=text]').setValue('Mein Text');
    await button(w, 'Speichern und lesen').trigger('click');
    const helper = useHelperStore();
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('helper-read'));
    expect(helper.texts).toHaveLength(1);
    expect(helper.texts[0]).toMatchObject({ title: 'Mein Text', source: 'paste' });
    expect(router.currentRoute.value.name).toBe('helper-read');
    expect(router.currentRoute.value.params.id).toBe(helper.texts[0].id);
  });

  it('loads a .txt file, lets the user change the encoding and stores it', async () => {
    const w = await mountView();
    const bytes = new Uint8Array([0x4D, 0xFC, ...new TextEncoder().encode('ller und '), 0xFC, ...new TextEncoder().encode(' lesen heute gemeinsam viele Seiten')]);
    const file = new File([bytes], 'notiz.txt', { type: 'text/plain' });
    const input = w.find('input[type=file]');
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true });
    await input.trigger('change');
    await flushPromises();
    expect(w.text()).toContain('notiz.txt');
    const select = w.find('select');
    expect(select.element.value).toBe('windows-1252'); // not valid UTF-8, detected
    expect(w.find('.preview').text()).toContain('ü');
    await select.setValue('utf-8');
    expect(w.find('.preview').text()).toContain('�');
    await select.setValue('windows-1252');
    await button(w, 'Speichern und lesen').trigger('click');
    const helper = useHelperStore();
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('helper-read'));
    expect(helper.texts[0].title).toBe('notiz');
    expect(helper.texts[0].source).toBe('txt');
    expect((await helper.getDocument(helper.texts[0].id)).chapters[0].text).toContain('Müller und ü lesen');
  });

  it('rejects a file that is too big without reading it', async () => {
    const w = await mountView();
    const file = new File(['x'], 'riesig.txt', { type: 'text/plain' });
    Object.defineProperty(file, 'size', { value: 25 * 1024 * 1024 });
    const spy = vi.spyOn(file, 'arrayBuffer');
    const input = w.find('input[type=file]');
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true });
    await input.trigger('change');
    await flushPromises();
    expect(w.find('[role=alert]').text()).toContain('zu groß');
    expect(spy).not.toHaveBeenCalled();
  });

  it('rejects non-text files', async () => {
    const w = await mountView();
    const file = new File(['PK'], 'bild.png', { type: 'image/png' });
    const input = w.find('input[type=file]');
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true });
    await input.trigger('change');
    await flushPromises();
    expect(w.find('[role=alert]').text()).toContain('.txt');
  });

  const pickFile = async (w, file) => {
    const input = w.find('input[type=file]');
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true });
    await input.trigger('change');
  };

  it('loads an .epub, shows its chapters and stores it with chapters', async () => {
    const w = await mountView();
    await pickFile(w, new File([makeEpub()], 'buch.epub', { type: 'application/epub+zip' }));
    await vi.waitFor(() => expect(w.text()).toContain('E-Book mit 2 Kapiteln'));
    expect(w.find('select').exists()).toBe(false); // no encoding choice for books
    expect(w.find('input[type=text]').element.value).toBe('Testbuch');
    await button(w, 'Speichern und lesen').trigger('click');
    const helper = useHelperStore();
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('helper-read'));
    expect(helper.texts[0]).toMatchObject({ source: 'epub', author: 'A. Autor', title: 'Testbuch' });
    const doc = await helper.getDocument(helper.texts[0].id);
    expect(doc.chapters.map((c) => c.title)).toEqual(['Erstes Kapitel', 'Zweites Kapitel']);
  });

  it('loads a .pdf and a saved web page and stores them with their source', async () => {
    const w = await mountView();
    await pickFile(w, new File([makePdf(['Ein Satz auf Seite eins mit genug Wörtern.'])], 'doc.pdf', { type: 'application/pdf' }));
    await vi.waitFor(() => expect(w.text()).toContain('PDF mit 1 Seiten'), { timeout: 5000 });
    await button(w, 'Speichern und lesen').trigger('click');
    const helper = useHelperStore();
    await vi.waitFor(() => expect(helper.texts[0]).toMatchObject({ source: 'pdf', title: 'doc' }), { timeout: 5000 });
    await helper.clearAll();
    const w2 = await mountView();
    await pickFile(w2, new File(['<html><title>Seite</title><body><p>Der Haupttext der Seite hat genug Wörter.</p></body></html>'], 'seite.html', { type: 'text/html' }));
    await vi.waitFor(() => expect(w2.text()).toContain('Gespeicherte Webseite'), { timeout: 5000 });
    await button(w2, 'Speichern und lesen').trigger('click');
    await vi.waitFor(() => expect(useHelperStore().texts[0]).toMatchObject({ source: 'html', title: 'Seite' }), { timeout: 5000 });
  });

  it('says clearly why a pdf cannot be read', async () => {
    const w = await mountView();
    await pickFile(w, new File(['kein pdf'], 'x.pdf', { type: 'application/pdf' }));
    await flushPromises();
    expect(w.find('[role=alert]').text()).toContain('kein gültiges PDF');
  });

  it('says clearly why an epub cannot be read', async () => {
    const w = await mountView();
    await pickFile(w, new File([makeEpub({ rights: true })], 'geschuetzt.epub'));
    await vi.waitFor(() => expect(w.find('[role=alert]').text()).toContain('kopiergeschützt'));
    await pickFile(w, new File(['PK-kaputt'], 'kaputt.epub'));
    await vi.waitFor(() => expect(w.find('[role=alert]').text()).toContain('kein gültiges EPUB'));
    expect(button(w, 'Speichern und lesen').attributes('disabled')).toBeDefined();
  });

  it('lists texts with progress, renames and deletes after a confirmation', async () => {
    const helper = useHelperStore();
    await helper.load();
    await helper.addDocument({ id: 'a', title: 'Alt', lang: 'de', source: 'paste', addedAt: 1, wordCount: 100, chars: 500, chapters: [{ title: 'x', text: body }] });
    await helper.savePosition('a', { index: 49, total: 100, finished: false });
    const w = await mountView();
    expect(w.text()).toContain('Alt');
    expect(w.text()).toContain('49 % gelesen');
    expect(w.text()).toContain('Weiterlesen');
    await button(w, 'Umbenennen').trigger('click');
    await w.find('.text input').setValue('Neu');
    await button(w, 'Speichern').trigger('click');
    await vi.waitFor(() => expect(w.text()).toContain('Neu'));
    await button(w, 'Löschen').trigger('click');
    expect(w.find('[role=alertdialog]').exists()).toBe(true);
    expect(helper.texts).toHaveLength(1);
    await button(w, 'Ja, löschen').trigger('click');
    await vi.waitFor(() => expect(helper.texts).toHaveLength(0));
    expect(w.text()).toContain('Noch keine Texte');
  });

  it('shows a clear message when the browser storage is full', async () => {
    const w = await mountView();
    const helper = useHelperStore();
    helper.addDocument = vi.fn().mockRejectedValue(Object.assign(new Error('full'), { name: 'QuotaExceededError' }));
    await w.find('textarea').setValue(body);
    await button(w, 'Speichern und lesen').trigger('click');
    await flushPromises();
    expect(w.find('[role=alert]').text()).toContain('Speicher des Browsers ist voll');
  });
});
