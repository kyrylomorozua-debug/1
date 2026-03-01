import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { appStore } from '../store/appStore';
import { Product } from '../domain/types';
import AppleCard from '../components/ui/AppleCard';
import DataTableShell from '../components/ui/DataTableShell';
import { Package, Search, ChevronDown, ChevronUp, Columns } from 'lucide-react';
import { ErrorBoundary } from '../components/ui/ErrorBoundary';

type SortField = 'name' | 'sku' | 'price' | 'stock';
type SortOrder = 'asc' | 'desc';

const AVAILABLE_COLUMNS = [
  { id: 'image', label: 'Фото' },
  { id: 'name', label: 'Назва' },
  { id: 'sku', label: 'SKU' },
  { id: 'price', label: 'Ціна' },
  { id: 'stock', label: 'Залишок' },
  { id: 'updated', label: 'Оновлено' }
];

function ProductsContent() {
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const itemsPerPage = 50;
  const navigate = useNavigate();

  const [sortField, setSortField] = useState<SortField>('name');
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc');

  const [visibleColumns, setVisibleColumns] = useState<string[]>(() => {
    const saved = localStorage.getItem('products_visible_columns');
    return saved ? JSON.parse(saved) : AVAILABLE_COLUMNS.map(c => c.id);
  });
  const [showColumnDropdown, setShowColumnDropdown] = useState(false);

  useEffect(() => {
    localStorage.setItem('products_visible_columns', JSON.stringify(visibleColumns));
  }, [visibleColumns]);

  useEffect(() => {
    const fetchProducts = async () => {
      try {
        const response = await fetch(`/api/products?page=${currentPage}&limit=${itemsPerPage}&search=${encodeURIComponent(search)}`);
        if (response.ok) {
          const data = await response.json();
          if (data.success) {
            setProducts(data.items);
            setTotalItems(data.total);
          }
        }
      } catch (error) {
        console.error('Failed to fetch products', error);
      }
    };

    // Debounce search
    const timeoutId = setTimeout(() => {
      fetchProducts();
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [currentPage, search]);

  const totalPages = Math.ceil(totalItems / itemsPerPage);

  useEffect(() => {
    setCurrentPage(1);
  }, [search]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  const sortedProducts = useMemo(() => {
    return [...products].sort((a, b) => {
      let aVal: any = '';
      let bVal: any = '';

      switch (sortField) {
        case 'name':
          aVal = (a.name || '').toLowerCase();
          bVal = (b.name || '').toLowerCase();
          break;
        case 'sku':
          aVal = (a.sku || '').toLowerCase();
          bVal = (b.sku || '').toLowerCase();
          break;
        case 'price':
          aVal = Number(a.price || 0);
          bVal = Number(b.price || 0);
          break;
        case 'stock':
          aVal = Number(a.inStockQty || 0);
          bVal = Number(b.inStockQty || 0);
          break;
      }

      if (aVal < bVal) return sortOrder === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortOrder === 'asc' ? 1 : -1;
      return 0;
    });
  }, [products, sortField, sortOrder]);

  const toggleColumn = (colId: string) => {
    setVisibleColumns(prev => 
      prev.includes(colId) ? prev.filter(id => id !== colId) : [...prev, colId]
    );
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) return null;
    return sortOrder === 'asc' ? <span className="ml-1">▲</span> : <span className="ml-1">▼</span>;
  };

  const isColVisible = (id: string) => visibleColumns.includes(id);

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold tracking-tight">Товари</h1>
      </div>

      <AppleCard className="p-4">
        <div className="flex flex-col md:flex-row gap-4 mb-6">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-black/20" size={16} />
            <input 
              type="text" 
              placeholder="Пошук за назвою або SKU..." 
              className="w-full bg-black/5 border-none rounded-xl py-2.5 pl-10 pr-4 text-sm outline-none"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          
          <div className="relative">
            <button 
              onClick={() => setShowColumnDropdown(!showColumnDropdown)}
              className="flex items-center gap-2 px-4 py-2.5 bg-black/5 rounded-xl text-sm font-medium hover:bg-black/10 transition-colors"
            >
              <Columns size={16} />
              <span>Колонки</span>
            </button>
            
            {showColumnDropdown && (
              <div className="absolute right-0 top-full mt-2 w-48 bg-white rounded-xl shadow-lg border border-black/5 p-2 z-10">
                {AVAILABLE_COLUMNS.map(col => (
                  <label key={col.id} className="flex items-center gap-2 p-2 hover:bg-black/5 rounded-lg cursor-pointer">
                    <input 
                      type="checkbox" 
                      checked={isColVisible(col.id)}
                      onChange={() => toggleColumn(col.id)}
                      className="rounded border-black/20 text-black focus:ring-black"
                    />
                    <span className="text-sm">{col.label}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="w-full overflow-x-auto custom-scrollbar">
          <table className="w-full high-density-table">
            <thead>
              <tr>
                {isColVisible('image') && <th></th>}
                {isColVisible('name') && (
                  <th className="cursor-pointer hover:bg-black/5 select-none" onClick={() => handleSort('name')}>
                    Назва {renderSortIcon('name')}
                  </th>
                )}
                {isColVisible('sku') && (
                  <th className="cursor-pointer hover:bg-black/5 select-none" onClick={() => handleSort('sku')}>
                    SKU {renderSortIcon('sku')}
                  </th>
                )}
                {isColVisible('price') && (
                  <th className="cursor-pointer hover:bg-black/5 select-none" onClick={() => handleSort('price')}>
                    Ціна {renderSortIcon('price')}
                  </th>
                )}
                {isColVisible('stock') && (
                  <th className="cursor-pointer hover:bg-black/5 select-none" onClick={() => handleSort('stock')}>
                    Залишок {renderSortIcon('stock')}
                  </th>
                )}
                {isColVisible('updated') && <th>Оновлено</th>}
              </tr>
            </thead>
            <tbody>
              {sortedProducts.map((p) => {
                const imageUrl = p.images?.[0]?.src || p.photoUrl || null;
                return (
                  <tr 
                    key={p.id} 
                    className="cursor-pointer hover:bg-black/[0.02] transition-colors"
                    onClick={() => navigate(`/products/${p.id}`)}
                  >
                    {isColVisible('image') && (
                      <td className="w-16">
                        <div className="w-10 h-10 rounded-lg bg-black/5 flex items-center justify-center overflow-hidden">
                          {imageUrl ? (
                            <img src={imageUrl} alt={p.name || 'Товар'} className="w-full h-full object-cover" />
                          ) : (
                            <Package size={20} className="text-black/20" />
                          )}
                        </div>
                      </td>
                    )}
                    {isColVisible('name') && <td className="font-medium text-sm">{p.name || 'Без назви'}</td>}
                    {isColVisible('sku') && <td className="text-xs text-black/40 font-mono">{p.sku || 'N/A'}</td>}
                    {isColVisible('price') && <td className="text-sm font-medium">{Number(p.price || 0).toFixed(2)} грн</td>}
                    {isColVisible('stock') && <td className="text-sm font-bold">{Number(p.inStockQty || 0)}</td>}
                    {isColVisible('updated') && (
                      <td className="text-xs text-black/40">
                        {p.date_modified ? new Date(p.date_modified).toLocaleString('uk-UA') : 'N/A'}
                      </td>
                    )}
                  </tr>
                );
              })}
              {sortedProducts.length === 0 && (
                <tr>
                  <td colSpan={visibleColumns.length} className="text-center py-10 text-black/20">Товарів не знайдено</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 mt-6">
            <button 
              disabled={currentPage === 1}
              onClick={() => setCurrentPage(p => p - 1)}
              className="px-3 py-1.5 rounded-lg bg-black/5 text-xs font-bold uppercase disabled:opacity-30"
            >
              Назад
            </button>
            <span className="text-xs font-medium text-black/40">
              Сторінка {currentPage} з {totalPages}
            </span>
            <button 
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage(p => p + 1)}
              className="px-3 py-1.5 rounded-lg bg-black/5 text-xs font-bold uppercase disabled:opacity-30"
            >
              Вперед
            </button>
          </div>
        )}
      </AppleCard>
    </div>
  );
}

export default function Products() {
  return (
    <ErrorBoundary>
      <ProductsContent />
    </ErrorBoundary>
  );
}
