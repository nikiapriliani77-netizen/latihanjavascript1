require('dotenv').config();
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
// ENDPOINT BUKU
// ==========================================
app.get('/api/books', authenticateToken, async (req, res) => {
  try {
    const books = await prisma.book.findMany({
      orderBy: { id: 'asc' },
      select: {
        id: true,
        title: true,
        authorId: true,
        categoryId: true
      }
    });
    res.json(books);
  } catch (error) {
    console.error("Error get books:", error);
    res.status(500).json({ message: "Gagal mengambil data buku", error: error.message });
  }
});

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

    res.json({ ...book, author, category });
  } catch (error) {
    console.error("Error get book by id:", error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

app.post('/api/books', authenticateToken, async (req, res) => {
  try {
    const { title, authorName, categoryId } = req.body;

    if (!title || !authorName || !categoryId) {
      return res.status(400).json({ message: 'Judul, Author, dan Kategori wajib diisi!' });
    }

    let author = await prisma.author.findFirst({ where: { name: authorName } });
    if (!author) {
      author = await prisma.author.create({ data: { name: authorName } });
    }

    const category = await prisma.category.findUnique({ where: { id: parseInt(categoryId) } });
    if (!category) {
      return res.status(400).json({ message: 'Kategori yang dipilih tidak valid!' });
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

app.put('/api/books/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { title, authorName, categoryId } = req.body;

    let authorId;
    let author, category;

    if (authorName) {
      author = await prisma.author.findFirst({ where: { name: authorName } });
      if (!author) author = await prisma.author.create({ data: { name: authorName } });
      authorId = author.id;
    }

    if (categoryId) {
      category = await prisma.category.findUnique({ where: { id: parseInt(categoryId) } });
    }

    const updatedBook = await prisma.book.update({
      where: { id: parseInt(id) },
      data: {
        ...(title && { title }),
        ...(authorId && { authorId }),
        ...(categoryId && { categoryId: parseInt(categoryId) }),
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

app.delete('/api/books/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const bookId = parseInt(id);

    const book = await prisma.book.findUnique({ where: { id: bookId } });
    if (!book) {
      return res.status(404).json({ message: 'Buku tidak ditemukan' });
    }

    const authorId = book.authorId;

    await prisma.book.delete({ where: { id: bookId } });
    await prisma.author.delete({ where: { id: authorId } });

    res.json({ message: 'Buku dan author berhasil dihapus dari database!' });
  } catch (error) {
    console.error("Error delete book:", error);
    res.status(500).json({ message: 'Gagal menghapus buku', error: error.message });
  }
});

// ==========================================
// ENDPOINT KATEGORI
// ==========================================
app.get('/api/categories', authenticateToken, async (req, res) => {
  try {
    const categories = await prisma.category.findMany({
      orderBy: { id: 'asc' },
      select: { id: true, name: true }
    });
    res.json(categories);
  } catch (error) {
    console.error("Error get categories:", error);
    res.status(500).json({ message: 'Gagal mengambil data kategori', error: error.message });
  }
});

app.post('/api/categories', authenticateToken, async (req, res) => {
  try {
    const { name } = req.body;
    if (!name) {
      return res.status(400).json({ message: 'Nama kategori wajib diisi!' });
    }

    const existing = await prisma.category.findFirst({ where: { name } });
    if (existing) {
      return res.status(400).json({ message: 'Kategori sudah ada!' });
    }

    const newCategory = await prisma.category.create({
      data: { name }
    });

    res.status(201).json({ message: 'Kategori berhasil ditambahkan!', category: newCategory });
  } catch (error) {
    console.error("Error post category:", error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

app.delete('/api/categories/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const catId = parseInt(id);

    await prisma.book.updateMany({
      where: { categoryId: catId },
      data: { categoryId: null }
    });

    await prisma.category.delete({
      where: { id: catId }
    });

    res.json({ message: 'Kategori berhasil dihapus!' });
  } catch (error) {
    console.error("Error delete category:", error);
    res.status(500).json({ message: 'Gagal menghapus kategori', error: error.message });
  }
});

// ==========================================
// ENDPOINT AUTHOR
// ==========================================
app.get('/api/authors', authenticateToken, async (req, res) => {
  try {
    const authors = await prisma.author.findMany({
      orderBy: { id: 'asc' },
      select: { id: true, name: true }
    });
    res.json(authors);
  } catch (error) {
    console.error("Error get authors:", error);
    res.status(500).json({ message: 'Gagal mengambil data author', error: error.message });
  }
});

// ==========================================
// RUN SERVER
// ==========================================
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server berjalan di http://localhost:${PORT}`);
});