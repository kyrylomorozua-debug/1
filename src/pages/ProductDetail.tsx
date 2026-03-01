import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Product } from '../domain/types';
import AppleCard from '../components/ui/AppleCard';
import { ArrowLeft, Package } from 'lucide-react';
import { ErrorBoundary } from '../components/ui/ErrorBoundary';

function ProductDetailContent() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [product, setProduct] = useState<Product | null>(null);

  const [isSyncingVariations, setIsSyncingVariations] = useState(false);

  useEffect(() => {
    const fetchProduct = async () => {
      try {
        const response = await fetch(`/api/products/${id}`);
        if (response.ok) {
          const data = await response.json();
          if (data.success) {
            setProduct(data.product);
          }
        } else {
          console.error('Product not found');
        }
      } catch (error) {
        console.error('Failed to fetch product', error);
      }
    };

    if (id) {
      fetchProduct();
    }
  }, [id]);

  const handleSyncVariations = async () => {
    if (!product) return;
    setIsSyncingVariations(true);
    try {
      const res = await fetch(`/api/woo/products/${product.id}/sync-variations`, { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        setProduct({ ...product, variationsData: data.variationsData });
      } else {
        alert('Помилка оновлення варіацій: ' + data.errors?.join(', '));
      }
    } catch (e) {
      alert('Помилка оновлення варіацій');
    } finally {
      setIsSyncingVariations(false);
    }
  };

  if (!product) {
    return <div className="p-10 text-center">Завантаження...</div>;
  }

  const imageUrl = product.images?.[0]?.src || product.photoUrl || null;

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div className="flex items-center gap-4">
        <button onClick={() => navigate('/products')} className="p-2 rounded-full hover:bg-black/5 transition-colors">
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-3xl font-bold tracking-tight">{product.name || 'Без назви'}</h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        <div className="md:col-span-1">
          <AppleCard className="p-4">
            <div className="aspect-square rounded-lg bg-black/5 flex items-center justify-center overflow-hidden">
              {imageUrl ? (
                <img src={imageUrl} alt={product.name || 'Товар'} className="w-full h-full object-cover" />
              ) : (
                <Package size={48} className="text-black/20" />
              )}
            </div>
          </AppleCard>
        </div>
        <div className="md:col-span-2">
          <AppleCard className="p-6">
            <div className="space-y-4">
              <div>
                <label className="text-xs text-black/40">SKU</label>
                <p className="font-mono text-sm">{product.sku || 'N/A'}</p>
              </div>
              <div>
                <label className="text-xs text-black/40">Ціна</label>
                <p className="text-2xl font-bold">{Number(product.price || 0).toFixed(2)} грн</p>
              </div>
              <div>
                <label className="text-xs text-black/40">Залишок</label>
                <p className="text-lg font-bold">{Number(product.inStockQty || 0)}</p>
              </div>
              {product.variations && product.variations.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs text-black/40">Варіації</label>
                    <button 
                      onClick={handleSyncVariations}
                      disabled={isSyncingVariations}
                      className="text-xs bg-black/5 hover:bg-black/10 px-2 py-1 rounded transition-colors disabled:opacity-50"
                    >
                      {isSyncingVariations ? 'Оновлення...' : 'Оновити варіації'}
                    </button>
                  </div>
                  
                  {(!product.variationsData || product.variationsData.length === 0) ? (
                    <div className="p-3 bg-amber-50 text-amber-800 rounded-lg text-sm">
                      Варіації ще не синхронізовані / не встигли завантажитись.
                    </div>
                  ) : (
                    <div className="space-y-2 mt-2">
                      {product.variationsData.map((v: any) => (
                        <div key={v.id} className="flex justify-between p-2 bg-black/5 rounded-lg text-sm">
                          <span>{v.attributes?.map((a: any) => a.option).join(', ') || 'N/A'}</span>
                          <span className="font-mono">{v.sku || 'N/A'}</span>
                          <span className="font-bold">{Number(v.price || v.sale_price || v.regular_price || 0).toFixed(2)} грн</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </AppleCard>
        </div>
      </div>
    </div>
  );
}

export default function ProductDetail() {
  return (
    <ErrorBoundary>
      <ProductDetailContent />
    </ErrorBoundary>
  );
}
