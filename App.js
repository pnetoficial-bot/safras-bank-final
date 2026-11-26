import React, { useState, useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, TextInput, ScrollView, StyleSheet, Alert, StatusBar, Modal, BackHandler, Animated } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CameraView, useCameraPermissions } from 'expo-camera';

const C = { bg: '#0A0805', card: '#17120A', line: '#3A2E14', gold: '#D4AF37', gold2: '#F3D679', dim: '#8C7B4F', text: '#F5ECD0', red: '#D9534F', green: '#7BC47F' };
const KEY = 'safras_bank_v2';
const DEV_PASS = '1959';
const INIT = { name: 'Jogador', balance: 5000, limit: 10000, interest: 10, interestType: 'simples', maxInst: 12, loan: 0, saved: 0, face: false, faceStatus: 'none', txs: [] };

const fmt = (n) => (n < 0 ? '-' : '') + 'R$ ' + Math.abs(n).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const num = (s) => { const v = parseFloat(String(s).replace(/\./g, '').replace(',', '.')); return isNaN(v) ? 0 : v; };
const now = () => { const d = new Date(); return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };
const loanTotal = (v, n, i, type) => (type === 'composto' ? v * Math.pow(1 + i / 100, n) : v * (1 + (i / 100) * n));

const mask = (k, v) => {
  const n = v.replace(/\D/g, '');
  if (k === 'cpf') return n.slice(0, 11).replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');
  if (k === 'cnpj') return n.slice(0, 14).replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2');
  if (k === 'phone') return n.slice(0, 11).replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d{1,4})$/, '$1-$2');
  return v;
};
const KINDS = [['cpf', 'CPF', '000.000.000-00'], ['cnpj', 'CNPJ', '00.000.000/0000-00'], ['phone', 'Celular', '(00) 00000-0000'], ['email', 'E-mail', 'nome@email.com'], ['rand', 'Aleatória', 'Chave aleatória']];
const validKey = (k, v) => {
  const n = v.replace(/\D/g, '');
  if (k === 'cpf') return n.length === 11;
  if (k === 'cnpj') return n.length === 14;
  if (k === 'phone') return n.length >= 10;
  if (k === 'email') return /\S+@\S+\.\S+/.test(v);
  return v.trim().length >= 8;
};

function Logo({ size = 64 }) {
  const r = size / 2;
  return (
    <View style={{ width: size, height: size, borderRadius: r, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center', borderWidth: size / 14, borderColor: C.gold2 }}>
      <View style={{ width: size * 0.78, height: size * 0.78, borderRadius: r, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: C.gold, fontSize: size * 0.5, fontWeight: '900', fontFamily: 'serif' }}>S</Text>
      </View>
    </View>
  );
}

function Finger({ color, size = 150 }) {
  const rings = [1, 0.84, 0.68, 0.52, 0.36, 0.2];
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {rings.map((r, i) => {
        const w = size * r;
        return <View key={i} style={{ position: 'absolute', width: w, height: w, borderRadius: w / 2, borderWidth: 3, borderColor: 'transparent', borderTopColor: color, borderLeftColor: i % 2 ? color : 'transparent', borderRightColor: i % 2 ? 'transparent' : color, transform: [{ rotate: (i * 35 - 20) + 'deg' }] }} />;
      })}
    </View>
  );
}

function Lock({ name, onOk }) {
  const p = useRef(new Animated.Value(0)).current;
  const anim = useRef(null);
  const start = () => { anim.current = Animated.timing(p, { toValue: 1, duration: 1000, useNativeDriver: true }); anim.current.start(({ finished }) => { if (finished) onOk(); }); };
  const stop = () => { if (anim.current) anim.current.stop(); Animated.timing(p, { toValue: 0, duration: 200, useNativeDriver: true }).start(); };
  return (
    <View style={[s.root, { alignItems: 'center', justifyContent: 'center', padding: 30 }]}>
      <StatusBar barStyle="light-content" backgroundColor={C.bg} />
      <Logo size={80} />
      <Text style={[s.brand, { marginLeft: 0, marginTop: 14 }]}>Safras Bank</Text>
      <Text style={{ color: C.text, fontSize: 17, marginTop: 6 }}>Conta de {name}</Text>
      <TouchableOpacity activeOpacity={1} onPressIn={start} onPressOut={stop} style={s.fpWrap}>
        <Finger color={C.line} />
        <Animated.View style={{ position: 'absolute', opacity: p }}><Finger color={C.gold2} /></Animated.View>
      </TouchableOpacity>
      <Text style={{ color: C.dim, textAlign: 'center' }}>Segure o dedo na digital por 1 segundo para entrar</Text>
    </View>
  );
}

function Btn({ label, onPress, ghost, style }) {
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.8} style={[s.btn, ghost && s.btnGhost, style]}>
      <Text style={[s.btnTxt, ghost && { color: C.gold }]}>{label}</Text>
    </TouchableOpacity>
  );
}

function Field({ label, value, onChangeText, numeric, secure, placeholder, keyboard }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput style={s.input} value={String(value)} onChangeText={onChangeText} keyboardType={keyboard || (numeric ? 'decimal-pad' : 'default')} secureTextEntry={secure} placeholder={placeholder} placeholderTextColor={C.dim} autoCapitalize="none" />
    </View>
  );
}

function Chips({ opts, value, onChange }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 14 }}>
      {opts.map(([k, l]) => (
        <TouchableOpacity key={k} onPress={() => onChange(k)} style={[s.chip, value === k && s.chipOn]}>
          <Text style={{ color: value === k ? C.bg : C.gold, fontWeight: '700' }}>{l}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

function Gate({ d, go, children }) {
  if (!d.face || d.faceStatus === 'approved') return children;
  if (d.faceStatus === 'sent') {
    return (
      <View style={s.gate}>
        <Text style={s.gateIcon}>⏳</Text>
        <Text style={s.h2}>Facial enviada</Text>
        <Text style={s.gateTxt}>Aguarde a autorização do banco. Este serviço fica indisponível até a análise ser concluída.</Text>
      </View>
    );
  }
  return (
    <View style={s.gate}>
      <Text style={s.gateIcon}>◉</Text>
      <Text style={s.h2}>Verificação facial necessária</Text>
      <Text style={s.gateTxt}>Por segurança, precisamos confirmar sua identidade antes de você usar este serviço.</Text>
      <Btn label="Fazer reconhecimento facial" onPress={() => go('face')} style={{ alignSelf: 'stretch' }} />
    </View>
  );
}

export default function App() {
  const [d, setD] = useState(INIT);
  const [ready, setReady] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [stack, setStack] = useState(['home']);
  const [pwModal, setPwModal] = useState(false);
  const [pw, setPw] = useState('');
  const scr = stack[stack.length - 1];
  const go = (k) => setStack((st) => [...st, k]);
  const back = () => setStack((st) => (st.length > 1 ? st.slice(0, -1) : st));

  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => { if (v) setD({ ...INIT, ...JSON.parse(v) }); }).catch(() => {}).finally(() => setReady(true));
  }, []);
  useEffect(() => { if (ready) AsyncStorage.setItem(KEY, JSON.stringify(d)).catch(() => {}); }, [d, ready]);
  useEffect(() => {
    const h = BackHandler.addEventListener('hardwareBackPress', () => {
      if (pwModal) { setPwModal(false); setPw(''); return true; }
      if (stack.length > 1) { back(); return true; }
      return false;
    });
    return () => h.remove();
  }, [stack, pwModal]);

  const addTx = (nd, title, value) => ({ ...nd, txs: [{ id: Date.now() + Math.random(), title, value, date: now() }, ...nd.txs].slice(0, 100) });
  const move = (title, value, extra = {}) => setD((p) => addTx({ ...p, ...extra, balance: p.balance + value }, title, value));

  const openDev = () => {
    if (pw === DEV_PASS) { setPwModal(false); setPw(''); go('dev'); }
    else { Alert.alert('Senha incorreta', 'Confira a senha e tente de novo.'); setPw(''); }
  };

  if (!ready) return <View style={[s.root, { alignItems: 'center', justifyContent: 'center' }]}><Logo size={90} /></View>;
  if (!unlocked) return <Lock name={d.name} onOk={() => setUnlocked(true)} />;

  const G = (el) => <Gate d={d} go={go}>{el}</Gate>;
  return (
    <View style={s.root}>
      <StatusBar barStyle="light-content" backgroundColor={C.bg} />
      <View style={s.header}>
        {scr === 'home' ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Logo size={40} />
              <Text style={s.brand}>Safras Bank</Text>
            </View>
            <TouchableOpacity onPress={() => setPwModal(true)} style={s.gear}><Text style={{ color: C.gold, fontSize: 22 }}>⚙</Text></TouchableOpacity>
          </>
        ) : (
          <TouchableOpacity onPress={back}><Text style={{ color: C.gold, fontSize: 16 }}>‹ Voltar</Text></TouchableOpacity>
        )}
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        {scr === 'home' && <Home d={d} go={go} />}
        {scr === 'pix' && G(<Pix d={d} move={move} back={back} />)}
        {scr === 'boleto' && G(<Boleto d={d} move={move} back={back} />)}
        {scr === 'loan' && G(<Loan d={d} move={move} back={back} />)}
        {scr === 'recarga' && G(<Recarga d={d} move={move} back={back} />)}
        {scr === 'cofre' && G(<Cofre d={d} setD={setD} addTx={addTx} />)}
        {scr === 'extrato' && <Extrato d={d} />}
        {scr === 'face' && <Face setD={setD} back={back} />}
        {scr === 'dev' && <Dev d={d} setD={setD} addTx={addTx} back={back} />}
      </ScrollView>

      <Modal transparent visible={pwModal} animationType="fade" onRequestClose={() => { setPwModal(false); setPw(''); }}>
        <View style={s.modalBg}>
          <View style={s.modal}>
            <Text style={s.h2}>Acesso dev</Text>
            <Text style={{ color: C.dim, marginBottom: 14 }}>Digite a senha para editar as informações da conta.</Text>
            <Field label="Senha" value={pw} onChangeText={setPw} secure numeric />
            <Btn label="Entrar" onPress={openDev} />
            <Btn label="Cancelar" ghost style={{ marginTop: 10 }} onPress={() => { setPwModal(false); setPw(''); }} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

function Home({ d, go }) {
  const items = [['pix', '◈', 'PIX'], ['boleto', '▤', 'Pagar boleto'], ['loan', '❖', 'Empréstimo'], ['recarga', '☎', 'Recarga de celular'], ['cofre', '◎', 'Cofrinho'], ['extrato', '☰', 'Extrato']];
  return (
    <>
      <Text style={{ color: C.dim, fontSize: 15 }}>Olá,</Text>
      <Text style={s.hello} numberOfLines={1} adjustsFontSizeToFit>{d.name}</Text>
      <View style={s.balanceCard}>
        <View style={s.stripe} />
        <Text style={{ color: C.dim, fontSize: 13 }}>Saldo em conta</Text>
        <Text style={s.balance} numberOfLines={1} adjustsFontSizeToFit>{fmt(d.balance)}</Text>
        <View style={s.rule} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}><Text style={s.small}>Limite de crédito</Text><Text style={s.smallV} numberOfLines={1} adjustsFontSizeToFit>{fmt(d.limit)}</Text></View>
          <View style={{ flex: 1, alignItems: 'flex-end' }}><Text style={s.small}>Dívida de empréstimo</Text><Text style={[s.smallV, d.loan > 0 && { color: C.red }]} numberOfLines={1} adjustsFontSizeToFit>{fmt(d.loan)}</Text></View>
        </View>
      </View>
      <View style={s.grid}>
        {items.map(([k, ic, l]) => (
          <TouchableOpacity key={k} style={s.tile} activeOpacity={0.8} onPress={() => go(k)}>
            <Text style={s.tileIcon}>{ic}</Text>
            <Text style={s.tileTxt}>{l}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <Text style={[s.h2, { marginTop: 22 }]}>Últimas movimentações</Text>
      <TxList txs={d.txs.slice(0, 4)} />
    </>
  );
}

function TxList({ txs }) {
  if (!txs.length) return <Text style={{ color: C.dim, marginTop: 8 }}>Nenhuma movimentação ainda. Faça um PIX para começar.</Text>;
  return txs.map((t) => (
    <View key={t.id} style={s.tx}>
      <View style={{ flex: 1, paddingRight: 8 }}><Text style={{ color: C.text, fontSize: 15 }}>{t.title}</Text><Text style={s.small}>{t.date}</Text></View>
      <Text style={{ color: t.value < 0 ? C.red : C.green, fontWeight: '700', fontSize: 14 }}>{t.value < 0 ? '-' : '+'} {fmt(Math.abs(t.value))}</Text>
    </View>
  ));
}

function Pix({ d, move, back }) {
  const [mode, setMode] = useState('send');
  const [kind, setKind] = useState('cpf');
  const [key, setKey] = useState('');
  const [who, setWho] = useState('');
  const [val, setVal] = useState('');
  const [msg, setMsg] = useState('');
  const k = KINDS.find((x) => x[0] === kind);
  const run = () => {
    const v = num(val);
    const label = who.trim() || key;
    if (!validKey(kind, key)) return Alert.alert('Chave inválida', 'Confira a chave ' + k[1] + ' e tente de novo.');
    if (v <= 0) return Alert.alert('Valor inválido', 'Digite um valor maior que zero.');
    if (mode === 'send' && v > d.balance) return Alert.alert('Saldo insuficiente', 'Seu saldo é ' + fmt(d.balance) + '.');
    Alert.alert(mode === 'send' ? 'Confirmar PIX' : 'Confirmar recebimento', fmt(v) + (mode === 'send' ? ' para ' : ' de ') + label + '\nChave: ' + key, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Confirmar', onPress: () => {
        move(mode === 'send' ? 'PIX enviado para ' + label : 'PIX recebido de ' + label, mode === 'send' ? -v : v);
        Alert.alert('PIX concluído', fmt(v), [{ text: 'OK', onPress: back }]);
      } },
    ]);
  };
  return (
    <>
      <Text style={s.h1}>PIX</Text>
      <View style={s.tabs}>
        <TouchableOpacity style={[s.tab, mode === 'send' && s.tabOn]} onPress={() => setMode('send')}><Text style={[s.tabTxt, mode === 'send' && { color: C.bg }]}>Enviar</Text></TouchableOpacity>
        <TouchableOpacity style={[s.tab, mode === 'recv' && s.tabOn]} onPress={() => setMode('recv')}><Text style={[s.tabTxt, mode === 'recv' && { color: C.bg }]}>Receber</Text></TouchableOpacity>
      </View>
      <Text style={s.label}>Tipo de chave</Text>
      <Chips opts={KINDS.map((x) => [x[0], x[1]])} value={kind} onChange={(x) => { setKind(x); setKey(''); }} />
      <Field label={mode === 'send' ? 'Chave do destinatário' : 'Chave de quem enviou'} value={key} onChangeText={(v) => setKey(mask(kind, v))} placeholder={k[2]} keyboard={kind === 'email' ? 'email-address' : kind === 'rand' ? 'default' : 'number-pad'} />
      <Field label="Nome (opcional)" value={who} onChangeText={setWho} placeholder="Ex.: Maria" />
      <Field label="Valor (R$)" value={val} onChangeText={setVal} numeric placeholder="0,00" />
      <Field label="Mensagem (opcional)" value={msg} onChangeText={setMsg} placeholder="Ex.: compra de safra" />
      <Btn label={mode === 'send' ? 'Continuar' : 'Registrar PIX recebido'} onPress={run} />
    </>
  );
}

function Boleto({ d, move, back }) {
  const [mode, setMode] = useState('scan');
  const [perm, req] = useCameraPermissions();
  const [code, setCode] = useState('');
  const [val, setVal] = useState('');
  const got = useRef(false);
  const apply = (data) => {
    const n = String(data).replace(/\D/g, '');
    setCode(n);
    let v = 0;
    if (n.length === 44) v = parseInt(n.slice(9, 19), 10) / 100;
    else if (n.length === 47) v = parseInt(n.slice(-10), 10) / 100;
    if (v > 0) setVal(v.toFixed(2).replace('.', ','));
  };
  const onScan = ({ data }) => { if (got.current) return; got.current = true; apply(data); setMode('type'); };
  const pay = () => {
    const v = num(val);
    if (code.replace(/\D/g, '').length < 10) return Alert.alert('Código inválido', 'Digite ou escaneie o código de barras do boleto.');
    if (v <= 0) return Alert.alert('Valor inválido', 'Digite o valor do boleto.');
    if (v > d.balance) return Alert.alert('Saldo insuficiente', 'Seu saldo é ' + fmt(d.balance) + '.');
    move('Boleto pago (' + code.slice(0, 5) + '...' + code.slice(-4) + ')', -v);
    Alert.alert('Boleto pago', fmt(v), [{ text: 'OK', onPress: back }]);
  };
  return (
    <>
      <Text style={s.h1}>Pagar boleto</Text>
      <View style={s.tabs}>
        <TouchableOpacity style={[s.tab, mode === 'scan' && s.tabOn]} onPress={() => { got.current = false; setMode('scan'); }}><Text style={[s.tabTxt, mode === 'scan' && { color: C.bg }]}>Escanear código</Text></TouchableOpacity>
        <TouchableOpacity style={[s.tab, mode === 'type' && s.tabOn]} onPress={() => setMode('type')}><Text style={[s.tabTxt, mode === 'type' && { color: C.bg }]}>Digitar código</Text></TouchableOpacity>
      </View>
      {mode === 'scan' ? (
        !perm ? null : !perm.granted ? (
          <View style={s.gate}>
            <Text style={s.gateTxt}>Permita o uso da câmera para escanear o código de barras do boleto.</Text>
            <Btn label="Permitir câmera" onPress={req} style={{ alignSelf: 'stretch' }} />
          </View>
        ) : (
          <View style={s.camBox}>
            <CameraView style={{ flex: 1 }} facing="back" onBarcodeScanned={onScan} />
            <View style={s.scanFrame} pointerEvents="none"><View style={s.scanLine} /></View>
            <Text style={s.camHint}>Aponte para o código de barras</Text>
          </View>
        )
      ) : (
        <>
          <Field label="Código de barras" value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 48))} keyboard="number-pad" placeholder="Digite os números do boleto" />
          <Field label="Valor (R$)" value={val} onChangeText={setVal} numeric placeholder="0,00" />
          <Btn label="Pagar boleto" onPress={pay} />
        </>
      )}
    </>
  );
}

function Loan({ d, move, back }) {
  const [val, setVal] = useState('');
  const opts = [1, 2, 3, 4, 6, 8, 10, 12, 18, 24, 36].filter((x) => x <= d.maxInst);
  if (!opts.length) opts.push(1);
  const [n, setN] = useState(opts[opts.length - 1] >= 1 ? 1 : 1);
  const avail = Math.max(0, d.limit - d.loan);
  const v = num(val);
  const total = loanTotal(v, n, d.interest, d.interestType);
  const ask = () => {
    if (v <= 0) return Alert.alert('Valor inválido', 'Digite quanto quer pedir.');
    if (v > avail) return Alert.alert('Acima do limite', 'Você ainda pode pedir ' + fmt(avail) + '.');
    move('Empréstimo contratado (' + n + 'x)', v, { loan: d.loan + total });
    Alert.alert('Empréstimo aprovado', 'Você recebeu ' + fmt(v) + '. Dívida total: ' + fmt(total) + ' em ' + n + 'x de ' + fmt(total / n) + '.', [{ text: 'OK', onPress: back }]);
  };
  const pay = () => {
    const p = Math.min(v, d.loan);
    if (d.loan <= 0) return Alert.alert('Sem dívida', 'Você não tem empréstimo em aberto.');
    if (p <= 0) return Alert.alert('Valor inválido', 'Digite quanto quer pagar.');
    if (p > d.balance) return Alert.alert('Saldo insuficiente', 'Seu saldo é ' + fmt(d.balance) + '.');
    move('Pagamento de empréstimo', -p, { loan: d.loan - p });
    Alert.alert('Pagamento feito', fmt(p), [{ text: 'OK', onPress: back }]);
  };
  return (
    <>
      <Text style={s.h1}>Empréstimo</Text>
      <View style={[s.balanceCard, { padding: 16, marginBottom: 16 }]}>
        <Text style={s.small}>Disponível para pedir</Text><Text style={s.smallV}>{fmt(avail)}</Text>
        <Text style={[s.small, { marginTop: 10 }]}>Juros ({d.interestType}, ao mês)</Text><Text style={s.smallV}>{d.interest}%</Text>
        <Text style={[s.small, { marginTop: 10 }]}>Dívida atual</Text><Text style={[s.smallV, d.loan > 0 && { color: C.red }]}>{fmt(d.loan)}</Text>
      </View>
      <Field label="Valor (R$)" value={val} onChangeText={setVal} numeric placeholder="0,00" />
      <Text style={s.label}>Parcelas</Text>
      <Chips opts={opts.map((x) => [x, x + 'x'])} value={n} onChange={setN} />
      {v > 0 && <Text style={{ color: C.gold2, marginBottom: 14 }}>Total a pagar: {fmt(total)} ({n}x de {fmt(total / n)})</Text>}
      <Btn label="Solicitar empréstimo" onPress={ask} />
      <Btn label="Pagar dívida (usa o valor acima)" ghost style={{ marginTop: 10 }} onPress={pay} />
    </>
  );
}

function Recarga({ d, move, back }) {
  const [op, setOp] = useState('Vivo');
  const [tel, setTel] = useState('');
  const [val, setVal] = useState(20);
  const go = () => {
    if (tel.replace(/\D/g, '').length < 10) return Alert.alert('Número inválido', 'Digite o DDD e o número do celular.');
    if (val > d.balance) return Alert.alert('Saldo insuficiente', 'Seu saldo é ' + fmt(d.balance) + '.');
    move('Recarga ' + op + ' ' + tel, -val);
    Alert.alert('Recarga feita', fmt(val) + ' para ' + tel, [{ text: 'OK', onPress: back }]);
  };
  return (
    <>
      <Text style={s.h1}>Recarga de celular</Text>
      <Text style={s.label}>Operadora</Text>
      <Chips opts={['Vivo', 'Claro', 'TIM', 'Oi'].map((x) => [x, x])} value={op} onChange={setOp} />
      <Field label="Celular" value={tel} onChangeText={(v) => setTel(mask('phone', v))} keyboard="number-pad" placeholder="(00) 00000-0000" />
      <Text style={s.label}>Valor</Text>
      <Chips opts={[15, 20, 30, 50, 100].map((x) => [x, 'R$ ' + x])} value={val} onChange={setVal} />
      <Btn label="Recarregar" onPress={go} />
    </>
  );
}

function Cofre({ d, setD, addTx }) {
  const [val, setVal] = useState('');
  const act = (sign) => {
    const v = num(val);
    if (v <= 0) return Alert.alert('Valor inválido', 'Digite um valor maior que zero.');
    if (sign > 0 && v > d.balance) return Alert.alert('Saldo insuficiente', 'Seu saldo é ' + fmt(d.balance) + '.');
    if (sign < 0 && v > d.saved) return Alert.alert('Cofrinho insuficiente', 'Você tem ' + fmt(d.saved) + ' guardado.');
    setD(addTx({ ...d, balance: d.balance - sign * v, saved: d.saved + sign * v }, sign > 0 ? 'Guardado no cofrinho' : 'Resgate do cofrinho', -sign * v));
    setVal('');
  };
  return (
    <>
      <Text style={s.h1}>Cofrinho</Text>
      <View style={[s.balanceCard, { padding: 16, marginBottom: 16 }]}>
        <Text style={s.small}>Guardado</Text>
        <Text style={[s.balance, { fontSize: 26 }]} numberOfLines={1} adjustsFontSizeToFit>{fmt(d.saved)}</Text>
      </View>
      <Field label="Valor (R$)" value={val} onChangeText={setVal} numeric placeholder="0,00" />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Btn label="Guardar" style={{ flex: 1 }} onPress={() => act(1)} />
        <Btn label="Resgatar" ghost style={{ flex: 1 }} onPress={() => act(-1)} />
      </View>
    </>
  );
}

function Extrato({ d }) {
  return (<><Text style={s.h1}>Extrato</Text><TxList txs={d.txs} /></>);
}

function Face({ setD, back }) {
  const [perm, req] = useCameraPermissions();
  const ref = useRef(null);
  const [step, setStep] = useState(0);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const steps = ['Tire uma foto de frente', 'Tire uma foto de lado', 'Tire uma foto segurando seu documento'];
  if (!perm) return null;
  if (!perm.granted) {
    return (
      <View style={s.gate}>
        <Text style={s.h2}>Câmera necessária</Text>
        <Text style={s.gateTxt}>Permita o uso da câmera para fazer o reconhecimento facial.</Text>
        <Btn label="Permitir câmera" onPress={req} style={{ alignSelf: 'stretch' }} />
      </View>
    );
  }
  const snap = async () => {
    if (busy || !ready) return;
    setBusy(true);
    try { await ref.current.takePictureAsync({ quality: 0.2, skipProcessing: true }); } catch (e) {}
    setBusy(false);
    if (step < 2) setStep(step + 1);
    else {
      setD((p) => ({ ...p, faceStatus: 'sent' }));
      Alert.alert('Facial enviada', 'Aguarde a autorização do banco.');
      back();
    }
  };
  return (
    <>
      <Text style={s.h1}>Reconhecimento facial</Text>
      <Text style={{ color: C.gold2, fontSize: 17, marginBottom: 4 }}>{steps[step]}</Text>
      <Text style={{ color: C.dim, marginBottom: 12 }}>Etapa {step + 1} de 3</Text>
      <View style={s.camBox}>
        <CameraView ref={ref} style={{ flex: 1 }} facing="front" onCameraReady={() => setReady(true)} />
        <View style={s.oval} pointerEvents="none" />
      </View>
      <Btn label={busy ? 'Enviando...' : step < 2 ? 'Tirar foto' : 'Tirar foto e enviar'} onPress={snap} style={{ marginTop: 16 }} />
    </>
  );
}

function Dev({ d, setD, addTx, back }) {
  const [f, setF] = useState({ name: d.name, balance: String(d.balance), limit: String(d.limit), interest: String(d.interest), interestType: d.interestType, maxInst: String(d.maxInst), loan: String(d.loan), face: d.face });
  const [adj, setAdj] = useState('');
  const set = (k) => (v) => setF({ ...f, [k]: v });
  const save = () => {
    const fs = f.face !== d.face ? 'none' : d.faceStatus;
    setD({ ...d, name: f.name.trim() || 'Jogador', balance: num(f.balance), limit: num(f.limit), interest: num(f.interest), interestType: f.interestType, maxInst: Math.max(1, Math.round(num(f.maxInst))), loan: num(f.loan), face: f.face, faceStatus: fs });
    Alert.alert('Salvo', 'As informações da conta foram atualizadas.', [{ text: 'OK', onPress: back }]);
  };
  const adjust = (sign) => {
    const v = num(adj);
    if (v <= 0) return Alert.alert('Valor inválido', 'Digite um valor maior que zero.');
    const nd = addTx({ ...d, balance: d.balance + sign * v }, sign > 0 ? 'Crédito do banco' : 'Débito do banco', sign * v);
    setD(nd); setF({ ...f, balance: String(nd.balance) }); setAdj('');
  };
  const clear = () => Alert.alert('Limpar extrato?', 'Isso apaga todo o histórico.', [{ text: 'Cancelar' }, { text: 'Limpar', style: 'destructive', onPress: () => setD({ ...d, txs: [] }) }]);
  const reset = () => Alert.alert('Resetar conta?', 'Volta tudo para os valores iniciais.', [{ text: 'Cancelar' }, { text: 'Resetar', style: 'destructive', onPress: () => { setD(INIT); back(); } }]);
  const statusTxt = { none: 'Pendente (nenhuma facial feita)', sent: 'Enviada, aguardando o banco', approved: 'Aprovada' }[d.faceStatus];
  return (
    <>
      <Text style={s.h1}>Acesso dev</Text>
      <Field label="Nome do titular (aparece na digital e no Olá)" value={f.name} onChangeText={set('name')} />
      <Field label="Saldo (R$)" value={f.balance} onChangeText={set('balance')} numeric />
      <Field label="Limite de crédito (R$)" value={f.limit} onChangeText={set('limit')} numeric />
      <Field label="Dívida atual (R$)" value={f.loan} onChangeText={set('loan')} numeric />
      <Text style={[s.h2, { marginTop: 10 }]}>Juros do empréstimo</Text>
      <Field label="Juros ao mês (%)" value={f.interest} onChangeText={set('interest')} numeric />
      <Text style={s.label}>Tipo de juros</Text>
      <Chips opts={[['simples', 'Simples'], ['composto', 'Composto']]} value={f.interestType} onChange={set('interestType')} />
      <Field label="Máximo de parcelas" value={f.maxInst} onChangeText={set('maxInst')} keyboard="number-pad" />
      <Text style={[s.h2, { marginTop: 10 }]}>Análise facial</Text>
      <Chips opts={[[true, 'Ativada'], [false, 'Desativada']]} value={f.face} onChange={set('face')} />
      <Text style={{ color: C.dim, marginBottom: 10 }}>Situação atual: {statusTxt}. Desativar a análise libera os serviços e apaga a facial.</Text>
      <Btn label="Salvar alterações" onPress={save} />
      <Btn label="Aprovar facial agora" ghost style={{ marginTop: 10 }} onPress={() => { setD({ ...d, faceStatus: 'approved' }); Alert.alert('Facial aprovada'); }} />
      <Text style={[s.h2, { marginTop: 28 }]}>Ajuste rápido de saldo</Text>
      <Field label="Valor (R$)" value={adj} onChangeText={setAdj} numeric placeholder="0,00" />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Btn label="Adicionar" style={{ flex: 1 }} onPress={() => adjust(1)} />
        <Btn label="Remover" ghost style={{ flex: 1 }} onPress={() => adjust(-1)} />
      </View>
      <Btn label="Limpar extrato" ghost style={{ marginTop: 24 }} onPress={clear} />
      <Btn label="Resetar conta" ghost style={{ marginTop: 10, borderColor: C.red }} onPress={reset} />
    </>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  header: { paddingTop: (StatusBar.currentHeight || 40) + 8, paddingHorizontal: 20, paddingBottom: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: C.line },
  brand: { color: C.gold, fontSize: 24, fontWeight: '800', marginLeft: 10, fontFamily: 'serif', letterSpacing: 0.5 },
  gear: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  hello: { color: C.text, fontSize: 28, fontWeight: '700', fontFamily: 'serif', marginBottom: 16 },
  balanceCard: { backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: C.gold, padding: 20, overflow: 'hidden' },
  stripe: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 6, backgroundColor: C.gold },
  balance: { color: C.gold2, fontSize: 26, fontWeight: '800', marginVertical: 6 },
  rule: { height: 1, backgroundColor: C.line, marginVertical: 14 },
  small: { color: C.dim, fontSize: 12 },
  smallV: { color: C.text, fontSize: 15, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 18 },
  tile: { width: '48%', backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.line, paddingVertical: 18, alignItems: 'center', marginBottom: 12 },
  tileIcon: { color: C.gold, fontSize: 28, marginBottom: 6 },
  tileTxt: { color: C.text, fontSize: 14, fontWeight: '600', textAlign: 'center' },
  h1: { color: C.gold, fontSize: 28, fontWeight: '800', fontFamily: 'serif', marginBottom: 16 },
  h2: { color: C.gold, fontSize: 19, fontWeight: '700', fontFamily: 'serif', marginBottom: 10 },
  label: { color: C.dim, fontSize: 13, marginBottom: 6 },
  input: { backgroundColor: C.card, color: C.text, borderRadius: 10, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, paddingVertical: 12, fontSize: 17 },
  btn: { backgroundColor: C.gold, borderRadius: 12, paddingVertical: 15, alignItems: 'center', borderWidth: 1, borderColor: C.gold },
  btnGhost: { backgroundColor: 'transparent' },
  btnTxt: { color: C.bg, fontWeight: '800', fontSize: 16 },
  tabs: { flexDirection: 'row', borderWidth: 1, borderColor: C.gold, borderRadius: 12, marginBottom: 18, overflow: 'hidden' },
  tab: { flex: 1, paddingVertical: 12, alignItems: 'center' },
  tabOn: { backgroundColor: C.gold },
  tabTxt: { color: C.gold, fontWeight: '700' },
  chip: { borderWidth: 1, borderColor: C.gold, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8, marginRight: 8, marginBottom: 8 },
  chipOn: { backgroundColor: C.gold },
  tx: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'center', padding: 24 },
  modal: { backgroundColor: C.bg, borderRadius: 18, borderWidth: 1, borderColor: C.gold, padding: 22 },
  fpWrap: { marginVertical: 50, width: 190, height: 190, borderRadius: 95, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  gate: { backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: C.gold, padding: 24, alignItems: 'center' },
  gateIcon: { color: C.gold, fontSize: 44, marginBottom: 10 },
  gateTxt: { color: C.text, textAlign: 'center', marginBottom: 18, lineHeight: 21 },
  camBox: { height: 400, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: C.gold, backgroundColor: '#000' },
  scanFrame: { position: 'absolute', left: '10%', right: '10%', top: '30%', height: 120, borderWidth: 2, borderColor: C.gold2, borderRadius: 10, justifyContent: 'center' },
  scanLine: { height: 2, backgroundColor: C.red },
  camHint: { position: 'absolute', bottom: 14, alignSelf: 'center', color: C.gold2, backgroundColor: 'rgba(0,0,0,0.6)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10 },
  oval: { position: 'absolute', alignSelf: 'center', top: '12%', width: 220, height: 290, borderRadius: 110, borderWidth: 3, borderColor: C.gold2, borderStyle: 'dashed' },
});
