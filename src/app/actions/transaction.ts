'use server';

import { supabase } from '@/lib/supabase';

export interface WorkerData {
  id?: string;
  fullName: string;
  ci: string;
  position: string;
  department: string;
  supervisorName: string;
}

export interface TransactionItemData {
  itemName: string;
  category: string;
  quantity: number;
  unit?: 'pza' | 'par' | 'metros';
  conditionReason: 'desgaste_natural' | 'dano_operativo' | 'defecto_fabrica' | 'cambio_talla' | 'nuevo' | 'en_desuso';
  photoUrl?: string | null;
}

export interface TransactionData {
  observations?: string;
  workerId: string;
  supervisorName: string;
  supervisorRoleTitle?: string;
  transactionType: 'devolucion' | 'entrega' | 'intercambio' | 'dotacion' | 'desuso';
  signatureUrl?: string | null;
  items: TransactionItemData[];
}

export interface CategoryData {
  id?: string;
  name: string;
}

/**
 * Obtener la lista de categorías dinámicas disponibles.
 * Silencia errores si la tabla 'categories' aún no fue creada en Supabase.
 */
export async function getCategories(): Promise<CategoryData[]> {
  const defaultCategories = [
    'EPP (Protección)',
    'Botiquines / Primeros Auxilios',
    'Ropa de Trabajo',
    'Herramientas'
  ];

  try {
    const { data: dbCategories, error } = await supabase
      .from('categories')
      .select('*')
      .order('name', { ascending: true });

    if (!error && dbCategories && dbCategories.length > 0) {
      return dbCategories.map((c) => ({ id: c.id, name: c.name }));
    }
  } catch {
    // Continuar suavemente si la tabla no existe en Supabase
  }

  try {
    const { data: invCategories } = await supabase
      .from('inventory_items')
      .select('category');

    const setCategories = new Set<string>(defaultCategories);
    if (invCategories) {
      invCategories.forEach((i) => {
        if (i.category) setCategories.add(i.category);
      });
    }

    return Array.from(setCategories).map((name) => ({ name }));
  } catch (error) {
    console.error('Error al obtener categorías de inventario:', error);
    return defaultCategories.map((name) => ({ name }));
  }
}

/**
 * Crear una nueva categoría personalizada.
 */
export async function addCategory(name: string) {
  try {
    const trimmed = name.trim();
    if (!trimmed) {
      return { success: false, error: 'El nombre de la categoría no puede estar vacío.' };
    }

    const { data, error } = await supabase
      .from('categories')
      .insert([{ name: trimmed }])
      .select()
      .single();

    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205' || error.message?.toLowerCase().includes('schema cache') || error.message?.toLowerCase().includes('not find')) {
        return { 
          success: false, 
          error: 'Falta crear la tabla `categories` en tu Supabase. Por favor ejecuta el script SQL en el SQL Editor de Supabase.' 
        };
      }
      if (error.code === '23505' || error.message?.toLowerCase().includes('unique') || error.message?.toLowerCase().includes('duplicate')) {
        return { success: false, error: `La categoría "${trimmed}" ya existe.` };
      }
      throw error;
    }

    return { success: true, item: data };
  } catch (error: any) {
    console.error('Error al agregar categoría:', error);
    return { 
      success: false, 
      error: error.message || 'Error al agregar la categoría.' 
    };
  }
}

/**
 * Eliminar una categoría personalizada.
 */
export async function deleteCategory(categoryName: string) {
  try {
    const { data: existingItems, error: checkError } = await supabase
      .from('inventory_items')
      .select('id')
      .eq('category', categoryName)
      .limit(1);

    if (!checkError && existingItems && existingItems.length > 0) {
      return { 
        success: false, 
        error: `No se puede eliminar la categoría "${categoryName}" porque tiene insumos registrados en almacén. Reasigna o elimina los insumos primero.` 
      };
    }

    const { error } = await supabase
      .from('categories')
      .delete()
      .eq('name', categoryName);

    if (error && (error.code === '42P01' || error.code === 'PGRST205' || error.message?.toLowerCase().includes('schema cache'))) {
      return { success: true };
    } else if (error) {
      throw error;
    }

    return { success: true };
  } catch (error: any) {
    console.error('Error al eliminar categoría:', error);
    return { success: false, error: error.message || 'Error al eliminar la categoría.' };
  }
}

/**
 * Buscar trabajadores por CI o Nombre completo.
 */
export async function searchWorkers(query: string) {
  try {
    if (!query) return [];

    const { data, error } = await supabase
      .from('workers')
      .select('*')
      .or(`ci.ilike.%${query}%,full_name.ilike.%${query}%`)
      .limit(10);

    if (error) throw error;

    return data.map((w) => ({
      id: w.id,
      fullName: w.full_name,
      ci: w.ci,
      position: w.position,
      department: w.department,
      supervisorName: w.supervisor_name,
    }));
  } catch (error) {
    console.error('Error al buscar trabajadores:', error);
    return [];
  }
}

/**
 * Obtener todos los trabajadores (para autocompletado inicial).
 */
export async function getWorkers() {
  try {
    const { data, error } = await supabase
      .from('workers')
      .select('*')
      .order('full_name', { ascending: true });

    if (error) throw error;
    return data.map((w) => ({
      id: w.id,
      fullName: w.full_name,
      ci: w.ci,
      position: w.position,
      department: w.department,
      supervisorName: w.supervisor_name,
    }));
  } catch (error) {
    console.error('Error al obtener trabajadores:', error);
    return [];
  }
}

/**
 * Crear un nuevo trabajador de forma rápida.
 */
export async function createWorker(worker: WorkerData) {
  try {
    const { data, error } = await supabase
      .from('workers')
      .insert([
        {
          full_name: worker.fullName,
          ci: worker.ci,
          position: worker.position,
          department: worker.department,
          supervisor_name: worker.supervisorName,
        },
      ])
      .select()
      .single();

    if (error) throw error;

    return {
      success: true,
      worker: {
        id: data.id,
        fullName: data.full_name,
        ci: data.ci,
        position: data.position,
        department: data.department,
        supervisorName: data.supervisor_name,
      },
    };
  } catch (error: any) {
    console.error('Error al crear trabajador:', error);
    if (error.code === '23505' || error.message?.toLowerCase().includes('unique') || error.message?.toLowerCase().includes('ci')) {
      return { success: false, error: 'Ya existe un trabajador registrado con esa Cédula de Identidad (C.I.).' };
    }
    return { success: false, error: error.message || 'Error al guardar el trabajador.' };
  }
}

/**
 * Obtener items de inventario.
 */
export async function getInventory() {
  try {
    const { data, error } = await supabase
      .from('inventory_items')
      .select('*')
      .order('name', { ascending: true });

    if (error) throw error;
    return data;
  } catch (error) {
    console.error('Error al obtener inventario:', error);
    return [];
  }
}

/**
 * Mapea una categoría al valor ENUM clásico de Supabase si la columna aún es de tipo ENUM estático
 */
function sanitizeCategoryForEnum(cat: string): string {
  const c = cat.toLowerCase();
  if (c.includes('ropa')) return 'ropa';
  if (c.includes('herramienta')) return 'herramientas';
  return 'epp';
}

/**
 * Registrar una transacción completa (cabecera, detalles y ajuste de inventario).
 * Resiliente a restricciones ENUM antiguas en Supabase.
 */
export async function registerTransaction(data: TransactionData) {
  try {
    if (data.observations !== undefined && (typeof data.observations !== 'string' || data.observations.trim().length > 3000)) return { success: false, error: 'Las observaciones deben tener como máximo 3000 caracteres.' };
    const observations = data.observations?.trim() || '';
    if (observations) {
      const { error } = await supabase.from('transactions').select('observations').limit(0);
      if (error) return { success: false, error: 'No se pudo comprobar el guardado de observaciones. Aplica la actualización 011 en Supabase y vuelve a intentar.' };
    }
    if (data.items.some(item => item.unit !== undefined && !['pza', 'par', 'metros'].includes(item.unit))) {
      return { success: false, error: 'Selecciona una unidad válida: Pza, Par o Metros.' };
    }
    if (data.items.some(item => item.unit !== undefined)) {
      const { error } = await supabase.from('transaction_items').select('unit').limit(0);
      if (error) return { success: false, error: 'No se pudo comprobar el guardado de unidades. Revisa la conexión y aplica la actualización de unidades en Supabase antes de registrar el acta.' };
    }
    // 1. Insertar Cabecera de la Transacción (con fallback a 'entrega' o 'devolucion')
    let targetType = data.transactionType;
    let { data: transData, error: transError } = await supabase
      .from('transactions')
      .insert([
        {
          worker_id: data.workerId,
          supervisor_name: data.supervisorName,
          transaction_type: targetType,
          signature_url: data.signatureUrl || '',
          ...(observations ? { observations } : {}),
        },
      ])
      .select()
      .single();

    if (transError && (transError.message?.toLowerCase().includes('enum') || transError.code === '22P02')) {
      targetType = (data.transactionType === 'dotacion' || data.transactionType === 'desuso') ? 'entrega' : 'devolucion';
      const retryTrans = await supabase
        .from('transactions')
        .insert([
          {
            worker_id: data.workerId,
            supervisor_name: data.supervisorName,
            transaction_type: targetType,
            signature_url: data.signatureUrl || '',
          ...(observations ? { observations } : {}),
          },
        ])
        .select()
        .single();

      if (retryTrans.error) {
        throw retryTrans.error;
      }
      transData = retryTrans.data;
    } else if (transError) {
      throw transError;
    }

    const transactionId = transData.id;

    // 2. Insertar los detalles de los items (con fallback para category y condition_reason)
    let itemsToInsert = data.items.map((item) => ({
      transaction_id: transactionId,
      item_name: item.itemName,
      category: item.category,
      quantity: Number(item.quantity),
      ...(item.unit ? { unit: item.unit } : {}),
      condition_reason: item.conditionReason,
      photo_url: item.photoUrl || null,
    }));

    let { error: itemsError } = await supabase
      .from('transaction_items')
      .insert(itemsToInsert);

    if (itemsError && (itemsError.message?.toLowerCase().includes('enum') || itemsError.code === '22P02')) {
      itemsToInsert = data.items.map((item) => ({
        transaction_id: transactionId,
        item_name: item.itemName,
        category: sanitizeCategoryForEnum(item.category),
        quantity: Number(item.quantity),
        ...(item.unit ? { unit: item.unit } : {}),
        condition_reason: item.conditionReason === 'nuevo' ? 'desgaste_natural' : item.conditionReason === 'en_desuso' ? 'dano_operativo' : item.conditionReason,
        photo_url: item.photoUrl || null,
      }));

      const retryItems = await supabase
        .from('transaction_items')
        .insert(itemsToInsert);

      if (retryItems.error) {
        throw retryItems.error;
      }
    } else if (itemsError) {
      throw itemsError;
    }

    // 3. Ajustar Inventario (Stock en base a la lógica real de negocio)
    for (const item of data.items) {
      const qty = Number(item.quantity);
      const { data: invData } = await supabase
        .from('inventory_items')
        .select('id, current_stock')
        .eq('name', item.itemName)
        .single();

      if (invData) {
        let newStock = Number(invData.current_stock);

        if (data.transactionType === 'entrega' || data.transactionType === 'dotacion' || data.transactionType === 'desuso') {
          newStock = Math.max(0, newStock - qty);
        } else if (data.transactionType === 'devolucion') {
          if (item.conditionReason === 'nuevo' || item.conditionReason === 'cambio_talla') {
            newStock = newStock + qty;
          }
        } else if (data.transactionType === 'intercambio') {
          newStock = Math.max(0, newStock - qty);
        }

        newStock = Math.round(newStock * 100) / 100;

        await supabase
          .from('inventory_items')
          .update({ current_stock: newStock, updated_at: new Date().toISOString() })
          .eq('id', invData.id);
      } else {
        let initialStock = 0;
        if (data.transactionType === 'devolucion' && (item.conditionReason === 'nuevo' || item.conditionReason === 'cambio_talla')) {
          initialStock = qty;
        }

        const invInsert = await supabase
          .from('inventory_items')
          .insert([
            {
              name: item.itemName,
              category: item.category,
              current_stock: initialStock,
            },
          ]);

        if (invInsert.error && (invInsert.error.message?.toLowerCase().includes('enum') || invInsert.error.code === '22P02')) {
          await supabase
            .from('inventory_items')
            .insert([
              {
                name: item.itemName,
                category: sanitizeCategoryForEnum(item.category),
                current_stock: initialStock,
              },
            ]);
        }
      }
    }

    return { success: true, transactionId };
  } catch (error: any) {
    console.error('Error al registrar transacción:', error);
    return { success: false, error: error.message || 'Error al registrar la transacción en la base de datos.' };
  }
}

/**
 * Obtener detalles completos de una transacción (para visualización e impresión).
 */
export async function getTransactionDetails(id: string) {
  try {
    const { data: trans, error: transError } = await supabase
      .from('transactions')
      .select(`
        *,
        workers (
          full_name,
          ci,
          position,
          department,
          supervisor_name
        )
      `)
      .eq('id', id)
      .single();

    if (transError) throw transError;

    const { data: items, error: itemsError } = await supabase
      .from('transaction_items')
      .select('*')
      .eq('transaction_id', id);

    if (itemsError) throw itemsError;

    const { count } = await supabase
      .from('transactions')
      .select('*', { count: 'exact', head: true })
      .lte('created_at', trans.created_at);

    const folio = String(count || 1).padStart(5, '0');

    return {
      success: true,
      transaction: {
        id: trans.id,
        folio,
        createdAt: trans.created_at,
        supervisorName: trans.supervisor_name,
        transactionType: trans.transaction_type,
        signatureUrl: trans.signature_url,
        observations: trans.observations || '',
        worker: {
          fullName: trans.workers ? trans.workers.full_name : 'No especificado',
          ci: trans.workers ? trans.workers.ci : 'S/N',
          position: trans.workers ? trans.workers.position : '-',
          department: trans.workers ? trans.workers.department : '-',
          supervisorName: trans.workers ? trans.workers.supervisor_name : trans.supervisor_name,
        },
      },
      items: items.map((i) => ({
        id: i.id,
        itemName: i.item_name,
        category: i.category,
        quantity: Number(i.quantity),
        unit: i.unit ?? null,
        conditionReason: i.condition_reason,
        photoUrl: i.photo_url,
      })),
    };
  } catch (error: any) {
    console.error('Error al obtener detalles de la transacción:', error);
    return { success: false, error: error.message || 'Error al obtener los detalles del acta.' };
  }
}

/**
 * Actualizar datos de un trabajador.
 */
export async function updateWorker(id: string, worker: WorkerData) {
  try {
    const { error } = await supabase
      .from('workers')
      .update({
        full_name: worker.fullName,
        ci: worker.ci,
        position: worker.position,
        department: worker.department,
        supervisor_name: worker.supervisorName,
      })
      .eq('id', id);

    if (error) throw error;
    return { success: true };
  } catch (error: any) {
    console.error('Error al actualizar trabajador:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Eliminar un trabajador (y todas sus transacciones asociadas en cascada).
 */
export async function deleteWorker(id: string) {
  try {
    const { data: transactions, error: transError } = await supabase
      .from('transactions')
      .select('id')
      .eq('worker_id', id);

    if (transError) throw transError;

    if (transactions && transactions.length > 0) {
      for (const t of transactions) {
        const res = await deleteTransaction(t.id);
        if (!res.success) throw new Error(res.error);
      }
    }

    const { error } = await supabase
      .from('workers')
      .delete()
      .eq('id', id);

    if (error) throw error;
    return { success: true };
  } catch (error: any) {
    console.error('Error al eliminar trabajador:', error);
    return { success: false, error: error.message || 'Error al eliminar trabajador.' };
  }
}

/**
 * Agregar un nuevo insumo al catálogo de inventario (con tratamiento de nombres duplicados).
 */
export async function addInventoryItem(name: string, category: string, currentStock: number) {
  const trimmedName = name.trim();
  try {
    let { data, error } = await supabase
      .from('inventory_items')
      .insert([
        {
          name: trimmedName,
          category,
          current_stock: Number(currentStock),
        }
      ])
      .select()
      .single();

    if (error && (error.message?.toLowerCase().includes('enum') || error.code === '22P02')) {
      const retry = await supabase
        .from('inventory_items')
        .insert([
          {
            name: trimmedName,
            category: sanitizeCategoryForEnum(category),
            current_stock: Number(currentStock),
          }
        ])
        .select()
        .single();

      if (!retry.error) {
        data = retry.data;
        error = null;
      } else {
        error = retry.error;
      }
    }

    if (error) {
      if (error.code === '23505' || error.message?.toLowerCase().includes('unique') || error.message?.toLowerCase().includes('key')) {
        return { 
          success: false, 
          error: `El insumo "${trimmedName}" ya existe en el catálogo. Para modificar su stock, usa la pestaña "Ajustar / Borrar".` 
        };
      }
      throw error;
    }

    return { success: true, item: data };
  } catch (error: any) {
    console.error('Error al agregar insumo:', error);
    if (error.code === '23505' || error.message?.toLowerCase().includes('unique') || error.message?.toLowerCase().includes('key')) {
      return { 
        success: false, 
        error: `El insumo "${trimmedName}" ya existe en el catálogo. Para modificar su stock, usa la pestaña "Ajustar / Borrar".` 
      };
    }
    return { success: false, error: error.message || 'El insumo ya existe en el catálogo.' };
  }
}

/**
 * Actualizar el stock actual de un insumo directamente.
 */
export async function updateInventoryStock(id: string, currentStock: number) {
  try {
    const { error } = await supabase
      .from('inventory_items')
      .update({
        current_stock: Number(currentStock),
        updated_at: new Date().toISOString()
      })
      .eq('id', id);

    if (error) throw error;
    return { success: true };
  } catch (error: any) {
    console.error('Error al actualizar stock:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Eliminar un insumo del catálogo.
 */
export async function deleteInventoryItem(id: string) {
  try {
    const { error } = await supabase
      .from('inventory_items')
      .delete()
      .eq('id', id);

    if (error) throw error;
    return { success: true };
  } catch (error: any) {
    console.error('Error al eliminar insumo:', error);
    return { success: false, error: error.message || 'No se puede eliminar el insumo si ya tiene registros de entrega o devolución.' };
  }
}

/**
 * Obtener historial de transacciones recientes para reimpresión.
 */
export async function getRecentTransactions() {
  try {
    const { data, error } = await supabase
      .from('transactions')
      .select(`
        id,
        created_at,
        transaction_type,
        supervisor_name,
        workers (
          full_name,
          ci
        )
      `)
      .order('created_at', { ascending: false });

    if (error) throw error;

    const totalCount = data.length;
    return data.map((t, index) => {
      const folio = String(totalCount - index).padStart(5, '0');
      const workerObj = Array.isArray(t.workers) ? t.workers[0] : t.workers;
      return {
        id: t.id,
        folio,
        createdAt: t.created_at,
        transactionType: t.transaction_type,
        supervisorName: t.supervisor_name,
        workerName: workerObj ? (workerObj as any).full_name : 'Desconocido',
        workerCi: workerObj ? (workerObj as any).ci : '',
      };
    });
  } catch (error) {
    console.error('Error al obtener transacciones:', error);
    return [];
  }
}

/**
 * Eliminar una transacción del historial y reversar su impacto en el inventario.
 */
export async function deleteTransaction(id: string) {
  try {
    const { data: trans, error: transError } = await supabase
      .from('transactions')
      .select('transaction_type')
      .eq('id', id)
      .single();

    if (transError && transError.code !== 'PGRST116') throw transError;

    if (trans) {
      const { data: items } = await supabase
        .from('transaction_items')
        .select('item_name, quantity, condition_reason')
        .eq('transaction_id', id);

      if (items && items.length > 0) {
        for (const item of items) {
          const qty = Number(item.quantity);
          const { data: invData } = await supabase
            .from('inventory_items')
            .select('id, current_stock')
            .eq('name', item.item_name)
            .single();

          if (invData) {
            let newStock = Number(invData.current_stock);
            if (trans.transaction_type === 'entrega' || trans.transaction_type === 'dotacion' || trans.transaction_type === 'intercambio' || trans.transaction_type === 'desuso') {
              newStock = newStock + qty;
            } else if (trans.transaction_type === 'devolucion') {
              if (item.condition_reason === 'nuevo' || item.condition_reason === 'cambio_talla') {
                newStock = Math.max(0, newStock - qty);
              }
            }

            newStock = Math.round(newStock * 100) / 100;

            await supabase
              .from('inventory_items')
              .update({ current_stock: newStock, updated_at: new Date().toISOString() })
              .eq('id', invData.id);
          }
        }
      }
    }

    const { error: delError } = await supabase
      .from('transactions')
      .delete()
      .eq('id', id);

    if (delError) throw delError;

    return { success: true };
  } catch (error: any) {
    console.error('Error al eliminar transacción:', error);
    return { success: false, error: error.message || 'No se pudo eliminar la transacción.' };
  }
}

/**
 * Obtener todos los ítems de una transacción para edición/gestión individual
 */
export async function getTransactionItems(transactionId: string) {
  try {
    const { data: trans, error: transError } = await supabase
      .from('transactions')
      .select(`
        id,
        transaction_type,
        supervisor_name,
        created_at,
        workers (
          full_name,
          ci,
          position,
          department
        )
      `)
      .eq('id', transactionId)
      .single();

    if (transError) throw transError;

    const { data: items, error: itemsError } = await supabase
      .from('transaction_items')
      .select('*')
      .eq('transaction_id', transactionId)
      .order('created_at', { ascending: true });

    if (itemsError) throw itemsError;

    return {
      success: true,
      transaction: trans,
      items: items || []
    };
  } catch (error: any) {
    console.error('Error al obtener ítems de la transacción:', error);
    return { success: false, error: error.message || 'Error al obtener ítems de la transacción', items: [] };
  }
}

/**
 * Eliminar un ítem individual de una transacción y revertir su inventario
 */
export async function deleteTransactionItem(itemId: string, transactionId: string) {
  try {
    // 1. Obtener la transacción y el ítem
    const { data: trans } = await supabase
      .from('transactions')
      .select('transaction_type')
      .eq('id', transactionId)
      .single();

    const { data: item, error: itemError } = await supabase
      .from('transaction_items')
      .select('id, item_name, quantity, condition_reason')
      .eq('id', itemId)
      .single();

    if (itemError || !item) {
      return { success: false, error: 'Ítem no encontrado.' };
    }

    const qty = Number(item.quantity);

    // 2. Revertir impacto en inventario
    if (trans) {
      const { data: invData } = await supabase
        .from('inventory_items')
        .select('id, current_stock')
        .eq('name', item.item_name)
        .single();

      if (invData) {
        let newStock = Number(invData.current_stock);
        if (
          trans.transaction_type === 'entrega' ||
          trans.transaction_type === 'dotacion' ||
          trans.transaction_type === 'intercambio' ||
          trans.transaction_type === 'desuso'
        ) {
          newStock = newStock + qty;
        } else if (trans.transaction_type === 'devolucion') {
          if (item.condition_reason === 'nuevo' || item.condition_reason === 'cambio_talla') {
            newStock = Math.max(0, newStock - qty);
          }
        }

        newStock = Math.round(newStock * 100) / 100;

        await supabase
          .from('inventory_items')
          .update({ current_stock: newStock, updated_at: new Date().toISOString() })
          .eq('id', invData.id);
      }
    }

    // 3. Eliminar de transaction_items
    const { error: delError } = await supabase
      .from('transaction_items')
      .delete()
      .eq('id', itemId);

    if (delError) throw delError;

    // Verificar si quedan ítems en la transacción
    const { data: remainingItems } = await supabase
      .from('transaction_items')
      .select('id')
      .eq('transaction_id', transactionId);

    const remainingCount = remainingItems?.length || 0;

    return { success: true, remainingCount };
  } catch (error: any) {
    console.error('Error al eliminar ítem de transacción:', error);
    return { success: false, error: error.message || 'Error al eliminar el ítem.' };
  }
}

/**
 * Actualizar un ítem de una transacción (nombre, cantidad, motivo)
 */
export async function updateTransactionItem(
  itemId: string,
  transactionId: string,
  updates: { itemName?: string; quantity?: number; conditionReason?: string }
) {
  try {
    const { data: trans } = await supabase
      .from('transactions')
      .select('transaction_type')
      .eq('id', transactionId)
      .single();

    const { data: currentItem, error: itemError } = await supabase
      .from('transaction_items')
      .select('*')
      .eq('id', itemId)
      .single();

    if (itemError || !currentItem) {
      return { success: false, error: 'Ítem no encontrado.' };
    }

    const oldQty = Number(currentItem.quantity);
    const newQty = updates.quantity !== undefined ? Number(updates.quantity) : oldQty;
    const diff = newQty - oldQty;

    // Si cambió la cantidad y existe en inventario, ajustar stock
    if (diff !== 0 && trans) {
      const { data: invData } = await supabase
        .from('inventory_items')
        .select('id, current_stock')
        .eq('name', currentItem.item_name)
        .single();

      if (invData) {
        let newStock = Number(invData.current_stock);
        if (
          trans.transaction_type === 'entrega' ||
          trans.transaction_type === 'dotacion' ||
          trans.transaction_type === 'intercambio' ||
          trans.transaction_type === 'desuso'
        ) {
          // Si aumentó la entrega (diff > 0), resta más stock del almacén
          newStock = Math.max(0, newStock - diff);
        } else if (trans.transaction_type === 'devolucion') {
          if (currentItem.condition_reason === 'nuevo' || currentItem.condition_reason === 'cambio_talla') {
            newStock = newStock + diff;
          }
        }

        newStock = Math.round(newStock * 100) / 100;

        await supabase
          .from('inventory_items')
          .update({ current_stock: newStock, updated_at: new Date().toISOString() })
          .eq('id', invData.id);
      }
    }

    // Actualizar registro en transaction_items
    const updatePayload: any = {};
    if (updates.itemName) updatePayload.item_name = updates.itemName.trim();
    if (updates.quantity !== undefined) updatePayload.quantity = newQty;
    if (updates.conditionReason) updatePayload.condition_reason = updates.conditionReason;

    const { error: updError } = await supabase
      .from('transaction_items')
      .update(updatePayload)
      .eq('id', itemId);

    if (updError) throw updError;

    return { success: true };
  } catch (error: any) {
    console.error('Error al actualizar ítem de transacción:', error);
    return { success: false, error: error.message || 'Error al actualizar el ítem.' };
  }
}

export interface ConsolidatedReportFilter {
  startDate?: string;
  endDate?: string;
  monthYear?: string;
  category?: string;
  transactionType?: string;
}

/**
 * Obtener reporte consolidado para planilla mensual o por fechas.
 * Une transacciones, trabajadores y los ítems detallados de cada entrega/devolución.
 */
export async function getConsolidatedTransactionsReport(filters?: ConsolidatedReportFilter) {
  try {
    let query = supabase
      .from('transactions')
      .select(`
        id,
        created_at,
        transaction_type,
        supervisor_name,
        signature_url,
        workers (
          full_name,
          ci,
          position,
          department
        ),
        transaction_items (
          id,
          item_name,
          category,
          quantity,
          condition_reason
        )
      `)
      .order('created_at', { ascending: true }); // Orden cronológico para planillas oficiales

    // Filtro de Rango de Fechas o Mes
    if (filters?.monthYear && filters.monthYear !== 'all') {
      const [yearStr, monthStr] = filters.monthYear.split('-');
      const year = parseInt(yearStr, 10);
      const month = parseInt(monthStr, 10);
      const startOfMonth = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0)).toISOString();
      const endOfMonth = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999)).toISOString();
      query = query.gte('created_at', startOfMonth).lte('created_at', endOfMonth);
    } else {
      if (filters?.startDate) {
        query = query.gte('created_at', `${filters.startDate}T00:00:00.000Z`);
      }
      if (filters?.endDate) {
        query = query.lte('created_at', `${filters.endDate}T23:59:59.999Z`);
      }
    }

    // Filtro por tipo de transacción a nivel de BD si corresponde
    if (filters?.transactionType && filters.transactionType !== 'all') {
      if (filters.transactionType === 'entregas_todas') {
        query = query.in('transaction_type', ['dotacion', 'entrega', 'intercambio']);
      } else if (filters.transactionType === 'desuso_devolucion') {
        query = query.in('transaction_type', ['desuso', 'devolucion']);
      } else {
        query = query.eq('transaction_type', filters.transactionType);
      }
    }

    const { data, error } = await query;
    if (error) throw error;

    if (!data || data.length === 0) {
      return {
        success: true,
        records: [],
        summary: {
          totalTransactions: 0,
          totalClothingQuantity: 0,
          totalToolsScrapQuantity: 0,
          totalEppQuantity: 0,
          totalOtherQuantity: 0,
          totalWorkersBenefited: 0,
        }
      };
    }

    // Mapear y procesar ítems con filtro de categoría si está activo
    const targetCategory = (filters?.category && filters.category !== 'all') ? filters.category.toLowerCase().trim() : null;

    const records: any[] = [];
    let totalClothingQty = 0;
    let totalToolsScrapQty = 0;
    let totalEppQty = 0;
    let totalOtherQty = 0;
    const workerCiSet = new Set<string>();

    data.forEach((t, index) => {
      const workerObj = Array.isArray(t.workers) ? t.workers[0] : t.workers;
      const rawItems = Array.isArray(t.transaction_items) ? t.transaction_items : [];

      // Filtrar ítems si se seleccionó una categoría específica
      const matchingItems = targetCategory 
        ? rawItems.filter(item => {
            const cat = (item.category || '').toLowerCase();
            const name = (item.item_name || '').toLowerCase();
            if (targetCategory === 'ropa de trabajo') {
              return cat.includes('ropa') || name.includes('pantalon') || name.includes('camisa') || name.includes('overol') || name.includes('mameluco') || name.includes('chaqueta') || name.includes('chaleco');
            }
            if (targetCategory === 'herramientas') {
              return cat.includes('herramienta') || item.condition_reason === 'en_desuso' || t.transaction_type === 'desuso';
            }
            if (targetCategory === 'epp (protección)' || targetCategory === 'epp') {
              return cat.includes('epp') || cat.includes('proteccion');
            }
            return cat.includes(targetCategory);
          })
        : rawItems;

      // Si se filtró por categoría y esta transacción no tiene ningún ítem de esa categoría, se excluye de la planilla
      if (targetCategory && matchingItems.length === 0) {
        return;
      }

      const itemsToCount = targetCategory ? matchingItems : rawItems;

      // Sumar estadísticas
      itemsToCount.forEach(item => {
        const qty = Number(item.quantity) || 0;
        const cat = (item.category || '').toLowerCase();
        const name = (item.item_name || '').toLowerCase();

        if (cat.includes('ropa') || name.includes('pantalon') || name.includes('camisa') || name.includes('overol') || name.includes('mameluco') || name.includes('chaqueta') || name.includes('chaleco')) {
          totalClothingQty += qty;
        } else if (cat.includes('herramienta') || item.condition_reason === 'en_desuso' || t.transaction_type === 'desuso') {
          totalToolsScrapQty += qty;
        } else if (cat.includes('epp') || cat.includes('proteccion')) {
          totalEppQty += qty;
        } else {
          totalOtherQty += qty;
        }
      });

      const workerCi = workerObj ? (workerObj as any).ci : '';
      if (workerCi) workerCiSet.add(workerCi);

      records.push({
        id: t.id,
        folio: String(index + 1).padStart(5, '0'),
        date: t.created_at,
        transactionType: t.transaction_type,
        supervisorName: t.supervisor_name,
        signatureUrl: t.signature_url,
        workerName: workerObj ? (workerObj as any).full_name : 'No especificado',
        workerCi: workerCi || 'S/N',
        workerPosition: workerObj ? (workerObj as any).position : '-',
        workerDepartment: workerObj ? (workerObj as any).department : '-',
        items: itemsToCount.map(item => ({
          id: item.id,
          itemName: item.item_name,
          category: item.category,
          quantity: Number(item.quantity),
          conditionReason: item.condition_reason,
        }))
      });
    });

    return {
      success: true,
      records,
      summary: {
        totalTransactions: records.length,
        totalClothingQuantity: totalClothingQty,
        totalToolsScrapQuantity: totalToolsScrapQty,
        totalEppQuantity: totalEppQty,
        totalOtherQuantity: totalOtherQty,
        totalWorkersBenefited: workerCiSet.size,
      }
    };
  } catch (error: any) {
    console.error('Error al generar reporte de planilla consolidada:', error);
    return {
      success: false,
      records: [],
      summary: {
        totalTransactions: 0,
        totalClothingQuantity: 0,
        totalToolsScrapQuantity: 0,
        totalEppQuantity: 0,
        totalOtherQuantity: 0,
        totalWorkersBenefited: 0,
      },
      error: error.message || 'Error al obtener la planilla de transacciones.'
    };
  }
}
