import { useEffect, useState } from 'react';
import { KeyRound, Trash2 } from 'lucide-react';
import { ipc } from '../../ipc/client';
import {
  Button,
  Input,
  Field,
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardRow,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from '@renderer/components/ui';
import { PageHeader } from '@renderer/components/PageHeader';
import { EmptyState } from '@renderer/components/EmptyState';

export function SettingsView() {
  const [secrets, setSecrets] = useState<string[]>([]);
  const [label, setLabel] = useState('');
  const [value, setValue] = useState('');
  const [language, setLanguage] = useState<'pt' | 'en'>('pt');
  const [adding, setAdding] = useState(false);

  async function refresh() { setSecrets(await ipc.secrets.list()); }
  useEffect(() => { void refresh(); }, []);
  useEffect(() => {
    void ipc.settings.get('language').then(v => { if (v === 'en' || v === 'pt') setLanguage(v); });
  }, []);

  async function changeLanguage(v: 'pt' | 'en') {
    setLanguage(v);
    await ipc.settings.set('language', v);
  }

  async function add() {
    setAdding(true);
    try {
      await ipc.secrets.write(label, value);
      toast.success('Secret salvo');
      setLabel('');
      setValue('');
      void refresh();
    } catch (e) {
      toast.error('Falha ao salvar: ' + String(e));
    } finally {
      setAdding(false);
    }
  }

  async function remove(s: string) {
    try {
      await ipc.secrets.delete(s);
      toast.success('Secret removido');
      void refresh();
    } catch (e) {
      toast.error('Falha ao remover: ' + String(e));
    }
  }

  return (
    <div>
      <PageHeader title="Settings" description="Preferências e credenciais" />

      <div className="flex max-w-2xl flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Idioma padrão dos agentes</CardTitle>
          </CardHeader>
          <CardContent>
            <Field
              label="Idioma"
              hint="Aplica-se à extração de casos e é o default dos runs (pode ser sobrescrito ao criar um run)."
            >
              <Select value={language} onValueChange={v => void changeLanguage(v as 'pt' | 'en')}>
                <SelectTrigger className="w-56">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pt">Português</SelectItem>
                  <SelectItem value="en">English</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Secrets (keychain)</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {secrets.length === 0 ? (
              <EmptyState
                icon={KeyRound}
                title="Nenhum secret armazenado"
                description="Adicione uma credencial abaixo para guardá-la no keychain."
              />
            ) : (
              <div className="overflow-hidden rounded-md border border-border">
                {secrets.map(s => (
                  <CardRow key={s} className="bg-surface-2">
                    <span className="truncate font-mono text-sm text-fg">{s}</span>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8"
                      onClick={() => void remove(s)}
                    >
                      <Trash2 size={14} />
                    </Button>
                  </CardRow>
                ))}
              </div>
            )}

            <div className="flex items-end gap-2 border-t border-border pt-4">
              <Field label="Label" className="flex-1">
                <Input
                  placeholder="ANTHROPIC_API_KEY"
                  value={label}
                  onChange={e => setLabel(e.target.value)}
                />
              </Field>
              <Field label="Value" className="flex-1">
                <Input
                  type="password"
                  placeholder="••••••••"
                  value={value}
                  onChange={e => setValue(e.target.value)}
                />
              </Field>
              <Button onClick={() => void add()} loading={adding} disabled={!label || !value}>
                Add
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
