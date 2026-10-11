import { useEffect, useRef, useState } from 'react';
import { Keyboard, LayoutAnimation, Platform, View, type ViewProps } from 'react-native';

/**
 * Reemplazo liviano de KeyboardAvoidingView (que crasheaba con la New
 * Architecture, ver CLAUDE.md).
 *
 * Con edge-to-edge activado (Android 15 / SDK 54) `adjustResize` ya no achica
 * la ventana y el teclado tapa lo que esté abajo: los montos no se veían
 * mientras se escribían. Este contenedor mide cuánto lo pisa el teclado de
 * verdad y se agrega ese paddingBottom. Si el sistema sí achicó la ventana,
 * la superposición da 0 y no se suma nada (no hay doble espacio).
 *
 * Usarlo como raíz de pantallas con inputs y como overlay de los modales que
 * salen desde abajo (los Modal son ventanas aparte: el de la raíz no los cubre).
 */
export function KeyboardPaddingView({ style, children, ...rest }: ViewProps) {
  const ref = useRef<View>(null);
  const [inset, setInset] = useState(0);

  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const show = Keyboard.addListener(showEvt, (e) => {
      const keyboardTop = e.endCoordinates.screenY;
      ref.current?.measureInWindow((_x, y, _w, h) => {
        const overlap = Math.max(0, Math.round(y + h - keyboardTop));
        LayoutAnimation.configureNext(LayoutAnimation.create(180, 'easeOut', 'opacity'));
        setInset(overlap);
      });
    });
    const hide = Keyboard.addListener(hideEvt, () => {
      LayoutAnimation.configureNext(LayoutAnimation.create(160, 'easeOut', 'opacity'));
      setInset(0);
    });
    return () => { show.remove(); hide.remove(); };
  }, []);

  return (
    <View ref={ref} style={[style, inset > 0 && { paddingBottom: inset }]} {...rest}>
      {children}
    </View>
  );
}
