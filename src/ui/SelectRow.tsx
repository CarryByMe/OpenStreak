/**
 * Строка формы с выпадающим списком («Обычный» и «Минималистичный»): по нажатию у строки
 * всплывает меню вариантов — цветной кружок и название, у выбранного галочка. Варианты без
 * цвета («Без приоритета», «Без сферы») — пустое кольцо. Последним пунктом может идти действие
 * («+ Сфера»). Меню закрывается выбором, тапом мимо и системной «назад».
 * В режиме `multiple` галочки переключаются, а меню остаётся открытым; первым пунктом может
 * идти сброс всего выбора («Каждый день») — он закрывает меню.
 */
import React, { useRef, useState } from 'react';
import {
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type HostInstance,
} from 'react-native';
import { useT } from '../store/prefsStore';
import { usePalette } from '../store/themeStore';
import { softShadow } from '../theme/sticker';
import { ensureContrast } from '../theme/readable';
import { SPACE } from '../theme/metrics';
import { TYPE } from '../theme/type';
import { FormRow } from './FormRow';
import { Icon, type IconName } from './icons';

export type SelectOption<T> = {
  value: T;
  label: string;
  /** цвет кружка; без него — пустое кольцо */
  dot?: string;
  /** значок вместо кружка (варианты даты) */
  icon?: IconName;
};

type BaseProps<T> = {
  icon?: IconName;
  label: string;
  options: readonly SelectOption<T>[];
  /** значение задано (не по умолчанию): в строке рисуется акцентом */
  set?: boolean;
  /** действие последним пунктом меню, например «+ Сфера» */
  action?: { label: string; onPress: () => void };
  /** текст строки; по умолчанию — название выбранного (в multiple — перечисление) */
  valueText?: string;
};

type SingleProps<T> = BaseProps<T> & {
  multiple?: false;
  value: T;
  onChange: (v: T) => void;
  values?: never;
  onChangeValues?: never;
  reset?: never;
};

type MultiProps<T> = BaseProps<T> & {
  /** мультивыбор: галочки переключаются, меню закрывается только тапом мимо / «назад» */
  multiple: true;
  values: readonly T[];
  onChangeValues: (next: T[]) => void;
  value?: never;
  onChange?: never;
  /** первый пункт «сбросить всё» (например «Каждый день»): сбрасывает и закрывает меню */
  reset?: { label: string; icon?: IconName; onReset: () => void };
};

type Props<T> = SingleProps<T> | MultiProps<T>;

type Rect = { x: number; y: number; w: number; h: number };

const ITEM_H = 48;
const PAD = 8;
const EDGE = 16;
const MENU_W = 260;

export function SelectRow<T>(props: Props<T>) {
  const { icon, label, options, set, action, valueText } = props;
  const multiple = props.multiple === true;
  const value = props.value;
  const onChange = props.onChange;
  const values = props.values ?? [];
  const onChangeValues = props.onChangeValues;
  const reset = props.reset;
  const p = usePalette();
  const t = useT();
  const win = useWindowDimensions();
  const anchor = useRef<HostInstance>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  // Цвет сферы бывает любым — доводим до контраста на фоне шторки и на меню.
  const tint = (c: string | undefined) => (c ? ensureContrast(c, [p.bg, p.surface]) : undefined);
  const current = options.find((o) => Object.is(o.value, value));
  const chosen = options.filter((o) => values.some((v) => Object.is(v, o.value)));
  const rowValue =
    valueText ?? (multiple ? chosen.map((o) => o.label).join(', ') : (current?.label ?? ''));

  const show = () => {
    Keyboard.dismiss();
    anchor.current?.measureInWindow((x, y, w, h) => setRect({ x, y, w, h }));
  };
  const close = () => setRect(null);

  let menuStyle = null;
  if (rect) {
    const width = Math.min(MENU_W, win.width - 2 * EDGE);
    const count = options.length + (action ? 1 : 0) + (reset ? 1 : 0);
    const height = Math.min(count * ITEM_H + 2 * PAD, win.height * 0.5);
    const right = rect.x + rect.w;
    const left = Math.min(Math.max(EDGE, right - width), win.width - EDGE - width);
    const below = rect.y + rect.h;
    // Под строкой, а если не помещается — над ней.
    const top = below + height + EDGE <= win.height ? below : Math.max(EDGE, rect.y - height);
    menuStyle = { left, top, width, maxHeight: height };
  }

  const pick = (o: SelectOption<T>) => {
    if (multiple) {
      const sel = values.some((v) => Object.is(v, o.value));
      onChangeValues?.(sel ? values.filter((v) => !Object.is(v, o.value)) : [...values, o.value]);
    } else {
      onChange?.(o.value);
      close();
    }
  };

  return (
    <View ref={anchor} collapsable={false}>
      <FormRow
        icon={icon}
        label={label}
        value={rowValue}
        dot={multiple ? undefined : tint(current?.dot)}
        set={set}
        open={rect !== null}
        onPress={show}
      />
      <Modal
        transparent
        visible={rect !== null}
        animationType="fade"
        onRequestClose={close}
        statusBarTranslucent
        navigationBarTranslucent
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={close}
          style={StyleSheet.absoluteFill}
        />
        {menuStyle && (
          <View
            accessibilityViewIsModal
            style={[
              styles.menu,
              menuStyle,
              { backgroundColor: p.surface, borderColor: p.divider },
              softShadow(p, true),
            ]}
          >
            <ScrollView
              accessibilityRole={multiple ? 'group' : 'radiogroup'}
              accessibilityLabel={label}
              contentContainerStyle={styles.list}
            >
              {reset && (
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: values.length === 0 }}
                  accessibilityLabel={reset.label}
                  onPress={() => {
                    reset.onReset();
                    close();
                  }}
                  style={({ pressed }) => [styles.item, pressed && { backgroundColor: p.bg }]}
                >
                  {reset.icon ? (
                    <Icon name={reset.icon} size={18} tone="muted" />
                  ) : (
                    <View style={[styles.dot, { borderWidth: 1.5, borderColor: p.muted }]} />
                  )}
                  <Text numberOfLines={1} style={[TYPE.item, styles.label, { color: p.text }]}>
                    {reset.label}
                  </Text>
                  {values.length === 0 && <Icon name="check" size={18} tone="text" />}
                </Pressable>
              )}
              {options.map((o, i) => {
                const sel = multiple
                  ? values.some((v) => Object.is(v, o.value))
                  : Object.is(o.value, value);
                const dot = tint(o.dot);
                return (
                  <Pressable
                    key={i}
                    accessibilityRole={multiple ? 'checkbox' : 'radio'}
                    accessibilityState={{ checked: sel }}
                    accessibilityLabel={o.label}
                    onPress={() => pick(o)}
                    style={({ pressed }) => [styles.item, pressed && { backgroundColor: p.bg }]}
                  >
                    {o.icon ? (
                      <Icon name={o.icon} size={18} tone="muted" />
                    ) : (
                      <View
                        style={[
                          styles.dot,
                          dot
                            ? { backgroundColor: dot }
                            : { borderWidth: 1.5, borderColor: p.muted },
                        ]}
                      />
                    )}
                    <Text numberOfLines={1} style={[TYPE.item, styles.label, { color: p.text }]}>
                      {o.label}
                    </Text>
                    {sel && <Icon name="check" size={18} tone="text" />}
                  </Pressable>
                );
              })}
              {action && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={action.label}
                  onPress={() => {
                    close();
                    action.onPress();
                  }}
                  style={({ pressed }) => [styles.item, pressed && { backgroundColor: p.bg }]}
                >
                  <Icon name="plus" size={16} tone="muted" />
                  <Text numberOfLines={1} style={[TYPE.item, styles.label, { color: p.text }]}>
                    {action.label}
                  </Text>
                </Pressable>
              )}
            </ScrollView>
          </View>
        )}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  menu: { position: 'absolute', borderRadius: 20, borderWidth: 1 },
  list: { paddingVertical: PAD },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    height: ITEM_H,
    marginHorizontal: 6,
    paddingHorizontal: SPACE.lg - 6,
    borderRadius: 12,
  },
  dot: { width: 16, height: 16, borderRadius: 8 },
  label: { flex: 1 },
});
