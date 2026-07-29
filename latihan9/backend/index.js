const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const app = express();
const prisma = new PrismaClient();
const JWT_SECRET = process.env.JWT_SECRET || 'secret_key_super_aman';

app.use(cors());
app.use(express.json());

// ==========================================
// MIDDLEWARE AUTHENTICATION
// ==========================================
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ message: 'Akses ditolak, token tidak ditemukan!' });
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ message: 'Token tidak valid atau kedaluwarsa!' });
    }
    req.user = user;
    next();
  });
}

// ==========================================
// ENDPOINT AUTH (LOGIN & REGISTER)
// ==========================================

// REGISTER
app.post('/api/register', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email dan password wajib diisi!' });
    }

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      return res.status(400).json({ message: 'Email sudah terdaftar!' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = await prisma.user.create({
      data: { email, password: hashedPassword }
    });

    res.status(201).json({ message: 'Registrasi berhasil!', userId: newUser.id });
  } catch (error) {
    console.error("Error register:", error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// LOGIN
app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await prisma.user.findUnique({ where: { email } });

    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ message: 'Email atau password salah!' });
    }

    const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: '1d' });
    res.json({ message: 'Login berhasil!', token, email: user.email });
  } catch (error) {
    console.error("Error login:", error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// ==========================================
// ENDPOINT BUKU, AUTHOR, & KATEGORI
// ==========================================

// 1. GET ALL BOOKS (Menggunakan pencarian manual agar aman dari error skema)
// 1. GET ALL BOOKS (Aman meskipun Prisma Client belum generate)
app.get('/api/books', authenticateToken, async (req, res) => {
  try {
    const books = await prisma.book.findMany({
      orderBy: { id: 'asc' }
    });
    
    // Cek aman untuk author dan category jika modelnya belum ter-generate
    const authors = prisma.author ? await prisma.author.findMany() : [];
    const categories = prisma.category ? await prisma.category.findMany() : [];

    const formattedBooks = books.map(book => ({
      ...book,
      author: authors.find(a => a.id === book.authorId) || null,
      category: categories.find(c => c.id === book.categoryId) || null
    }));

    res.json(formattedBooks);
  } catch (error) {
    console.error("Error get books:", error);
    res.status(500).json({ message: "Gagal mengambil data buku", error: error.message });
  }
});

// 2. GET SINGLE BOOK BY ID
app.get('/api/books/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const book = await prisma.book.findUnique({
      where: { id: parseInt(id) }
    });

    if (!book) {
      return res.status(404).json({ message: 'Buku tidak ditemukan' });
    }

    const author = await prisma.author.findUnique({ where: { id: book.authorId } });
    const category = book.categoryId 
      ? await prisma.category.findUnique({ where: { id: book.categoryId } }) 
      : null;

    res.json({
      ...book,
      author,
      category
    });
  } catch (error) {
    console.error("Error get book by id:", error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// 3. GET ALL CATEGORIES
app.get('/api/categories', async (req, res) => {
  try {
    const categories = await prisma.category.findMany({
      orderBy: { id: 'asc' }
    });
    res.json(categories);
  } catch (error) {
    console.error("Error get categories:", error);
    res.status(500).json({ message: 'Gagal mengambil data kategori', error: error.message });
  }
});

// 4. GET ALL AUTHORS
app.get('/api/authors', async (req, res) => {
  try {
    const authors = await prisma.author.findMany({
      orderBy: { id: 'asc' }
    });
    res.json(authors);
  } catch (error) {
    console.error("Error get authors:", error);
    res.status(500).json({ message: 'Gagal mengambil data author', error: error.message });
  }
});

// 5. TAMBAH BUKU BARU
app.post('/api/books', authenticateToken, async (req, res) => {
  try {
    const { title, authorName, categoryName } = req.body;

    if (!title || !authorName || !categoryName) {
      return res.status(400).json({ message: 'Judul, Author, dan Kategori wajib diisi!' });
    }

    let author = await prisma.author.findFirst({ where: { name: authorName } });
    if (!author) {
      author = await prisma.author.create({ data: { name: authorName } });
    }

    let category = await prisma.category.findFirst({ where: { name: categoryName } });
    if (!category) {
      category = await prisma.category.create({ data: { name: categoryName } });
    }

    const newBook = await prisma.book.create({
      data: {
        title,
        authorId: author.id,
        categoryId: category.id,
      }
    });

    res.status(201).json({ 
      message: 'Buku berhasil ditambahkan!', 
      book: { ...newBook, author, category } 
    });
  } catch (error) {
    console.error("Error post book:", error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// 6. EDIT BUKU
app.put('/api/books/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { title, authorName, categoryName } = req.body;

    let authorId, categoryId;
    let author, category;

    if (authorName) {
      author = await prisma.author.findFirst({ where: { name: authorName } });
      if (!author) author = await prisma.author.create({ data: { name: authorName } });
      authorId = author.id;
    }

    if (categoryName) {
      category = await prisma.category.findFirst({ where: { name: categoryName } });
      if (!category) category = await prisma.category.create({ data: { name: categoryName } });
      categoryId = category.id;
    }

    const updatedBook = await prisma.book.update({
      where: { id: parseInt(id) },
      data: {
        ...(title && { title }),
        ...(authorId && { authorId }),
        ...(categoryId && { categoryId }),
      }
    });

    if (!author) {
      author = await prisma.author.findUnique({ where: { id: updatedBook.authorId } });
    }
    if (!category && updatedBook.categoryId) {
      category = await prisma.category.findUnique({ where: { id: updatedBook.categoryId } });
    }

    res.json({ 
      message: 'Buku berhasil diperbarui!', 
      book: { ...updatedBook, author, category: category || null } 
    });
  } catch (error) {
    console.error("Error put book:", error);
    res.status(500).json({ message: 'Gagal memperbarui buku', error: error.message });
  }
});

// 7. HAPUS BUKU
app.delete('/api/books/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    await prisma.book.delete({ where: { id: parseInt(id) } });
    res.json({ message: 'Buku berhasil dihapus!' });
  } catch (error) {
    console.error("Error delete book:", error);
    res.status(500).json({ message: 'Gagal menghapus buku', error: error.message });
  }
});

// ==========================================
// RUN SERVER
// ==========================================
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server berjalan di http://localhost:${PORT}`);
});